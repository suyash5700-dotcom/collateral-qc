-- Collateral QC: core schema
-- Run in Supabase SQL editor or with `supabase db push`.

-- Profiles (one per auth user) with a cached credit balance.
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  full_name text,
  credits integer not null default 0 check (credits >= 0),
  created_at timestamptz not null default now()
);

-- Append-only ledger: every change to a balance is recorded here.
create table public.credit_ledger (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  delta integer not null,
  reason text not null check (reason in ('signup_bonus','purchase','check','refund','admin')),
  ref text,                      -- check id or payment id
  created_at timestamptz not null default now()
);
create unique index credit_ledger_purchase_once on public.credit_ledger(ref) where reason = 'purchase';
create unique index credit_ledger_refund_once on public.credit_ledger(ref) where reason = 'refund';
create index on public.credit_ledger(user_id, created_at desc);

-- A quality check job.
create table public.checks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  status text not null default 'queued'
    check (status in ('queued','running','completed','failed')),
  stage text,                    -- human-readable progress, e.g. 'Fact-checking online'
  credits_spent integer not null default 0,
  files jsonb not null default '[]',   -- [{path, name, role: 'collateral'|'drawing'|'reference', mime, pages}]
  context jsonb not null default '{}', -- user-supplied facts: project name, RERA no., city, notes
  report jsonb,                  -- final structured report
  usage jsonb,                   -- token usage + estimated USD cost
  error text,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);
create index on public.checks(user_id, created_at desc);

-- Razorpay orders.
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  pack_id text not null,
  credits integer not null,
  amount_paise integer not null,
  currency text not null default 'INR',
  razorpay_order_id text unique not null,
  razorpay_payment_id text,
  status text not null default 'created' check (status in ('created','paid','failed')),
  created_at timestamptz not null default now()
);

-- Row level security: users can read only their own rows. All writes go through
-- the service role (server) or the security-definer functions below.
alter table public.profiles enable row level security;
alter table public.credit_ledger enable row level security;
alter table public.checks enable row level security;
alter table public.payments enable row level security;

create policy "own profile" on public.profiles for select using (auth.uid() = id);
create policy "own ledger" on public.credit_ledger for select using (auth.uid() = user_id);
create policy "own checks" on public.checks for select using (auth.uid() = user_id);
create policy "own payments" on public.payments for select using (auth.uid() = user_id);

-- Free credits on signup.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare bonus integer := 2;
begin
  insert into public.profiles (id, email, full_name, credits)
  values (new.id, new.email, new.raw_user_meta_data->>'full_name', bonus);
  insert into public.credit_ledger (user_id, delta, reason) values (new.id, bonus, 'signup_bonus');
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
for each row execute function public.handle_new_user();

-- Atomically spend credits. Raises if the balance is too low.
create or replace function public.spend_credits(p_user uuid, p_amount integer, p_ref text)
returns integer language plpgsql security definer set search_path = public as $$
declare new_balance integer;
begin
  update public.profiles set credits = credits - p_amount
  where id = p_user and credits >= p_amount
  returning credits into new_balance;
  if new_balance is null then
    raise exception 'INSUFFICIENT_CREDITS';
  end if;
  insert into public.credit_ledger (user_id, delta, reason, ref) values (p_user, -p_amount, 'check', p_ref);
  return new_balance;
end $$;

-- Add credits (purchase / refund / admin). Idempotent per (reason, ref) for purchase and refund.
create or replace function public.grant_credits(p_user uuid, p_amount integer, p_reason text, p_ref text)
returns integer language plpgsql security definer set search_path = public as $$
declare new_balance integer;
begin
  insert into public.credit_ledger (user_id, delta, reason, ref) values (p_user, p_amount, p_reason, p_ref);
  update public.profiles set credits = credits + p_amount where id = p_user returning credits into new_balance;
  return new_balance;
exception when unique_violation then
  select credits into new_balance from public.profiles where id = p_user;
  return new_balance; -- already granted
end $$;

revoke execute on function public.spend_credits(uuid, integer, text) from public, anon, authenticated;
revoke execute on function public.grant_credits(uuid, integer, text, text) from public, anon, authenticated;

-- Private storage bucket for uploads. Files live under <user_id>/<check_id>/...
insert into storage.buckets (id, name, public, file_size_limit)
values ('documents', 'documents', false, 104857600)
on conflict (id) do nothing;

create policy "upload own files" on storage.objects for insert to authenticated
  with check (bucket_id = 'documents' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "read own files" on storage.objects for select to authenticated
  using (bucket_id = 'documents' and (storage.foldername(name))[1] = auth.uid()::text);

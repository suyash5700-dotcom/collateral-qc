import Link from "next/link";
import { BRAND } from "@/lib/brand";
import { createClient } from "@/lib/supabase/server";

export async function Header() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  const user = data.user;
  let credits: number | null = null;
  if (user) {
    const { data: profile } = await supabase.from("profiles").select("credits").eq("id", user.id).single();
    credits = profile?.credits ?? 0;
  }

  return (
    <header className="no-print border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
        <Link href={user ? "/dashboard" : "/"} className="flex items-center gap-2 font-bold">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand-600 text-white">✓</span>
          {BRAND.name}
        </Link>
        {user ? (
          <nav className="flex items-center gap-2 text-sm sm:gap-4">
            <Link href="/dashboard" className="hidden text-slate-600 hover:text-ink sm:inline">
              My checks
            </Link>
            <Link href="/credits" className="rounded-full bg-brand-50 px-3 py-1 font-semibold text-brand-700">
              {credits} credit{credits === 1 ? "" : "s"}
            </Link>
            <Link href="/checks/new" className="btn-primary">
              New check
            </Link>
            <form action="/auth/signout" method="post">
              <button className="text-slate-500 hover:text-ink">Sign out</button>
            </form>
          </nav>
        ) : (
          <nav className="flex items-center gap-3 text-sm">
            <Link href="/#pricing" className="text-slate-600 hover:text-ink">
              Pricing
            </Link>
            <Link href="/login" className="btn-primary">
              Sign in
            </Link>
          </nav>
        )}
      </div>
    </header>
  );
}

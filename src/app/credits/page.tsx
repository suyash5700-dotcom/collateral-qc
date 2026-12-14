import { createClient } from "@/lib/supabase/server";
import { CREDIT_PACKS, PAGES_PER_CREDIT, formatINR } from "@/lib/pricing";
import { BuyButton } from "./buy-button";

export const metadata = { title: "Credits" };

const REASON: Record<string, string> = {
  signup_bonus: "Welcome bonus",
  purchase: "Purchase",
  check: "Quality check",
  refund: "Refund (check failed)",
  admin: "Adjustment",
};

export default async function CreditsPage() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  const [{ data: profile }, { data: ledger }] = await Promise.all([
    supabase.from("profiles").select("credits").eq("id", auth.user!.id).single(),
    supabase.from("credit_ledger").select("*").order("created_at", { ascending: false }).limit(50),
  ]);

  return (
    <div className="mx-auto max-w-5xl px-4 py-10">
      <h1 className="text-2xl font-bold">Credits</h1>
      <p className="mt-1 text-slate-600">
        Balance: <b className="text-ink">{profile?.credits ?? 0} credits</b>. One credit checks up to {PAGES_PER_CREDIT} pages.
      </p>

      <div className="mt-8 grid gap-6 sm:grid-cols-3">
        {CREDIT_PACKS.map((p) => (
          <div key={p.id} className="card flex flex-col">
            <h2 className="font-semibold">{p.name}</h2>
            <p className="text-sm text-slate-500">{p.blurb}</p>
            <p className="mt-4 text-3xl font-bold">{formatINR(p.pricePaise)}</p>
            <p className="mb-4 text-sm text-slate-600">{p.credits} credits</p>
            <BuyButton packId={p.id} />
          </div>
        ))}
      </div>
      <p className="mt-3 text-xs text-slate-500">Payments by Razorpay: UPI, cards, net banking and wallets. Prices include GST where applicable.</p>

      <h2 className="mt-12 text-lg font-semibold">History</h2>
      <div className="mt-3 overflow-hidden rounded-xl border border-slate-200 bg-white text-sm">
        {(ledger ?? []).map((l) => (
          <div key={l.id} className="flex justify-between border-b border-slate-100 px-4 py-3 last:border-0">
            <span>
              {REASON[l.reason] ?? l.reason}
              <span className="ml-2 text-xs text-slate-500">
                {new Date(l.created_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
              </span>
            </span>
            <span className={l.delta > 0 ? "font-semibold text-green-700" : "text-slate-700"}>
              {l.delta > 0 ? "+" : ""}
              {l.delta}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

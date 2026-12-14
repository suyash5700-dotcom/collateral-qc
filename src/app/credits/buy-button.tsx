"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

type RazorpayCtor = new (opts: Record<string, unknown>) => { open(): void };
declare global {
  interface Window {
    Razorpay?: RazorpayCtor;
  }
}

function loadCheckout(): Promise<RazorpayCtor> {
  return new Promise((resolve, reject) => {
    if (window.Razorpay) return resolve(window.Razorpay);
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload = () => (window.Razorpay ? resolve(window.Razorpay) : reject(new Error("Checkout failed to load")));
    s.onerror = () => reject(new Error("Checkout failed to load"));
    document.body.appendChild(s);
  });
}

export function BuyButton({ packId }: { packId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function buy() {
    setBusy(true);
    setMsg(null);
    try {
      const [Razorpay, res] = await Promise.all([
        loadCheckout(),
        fetch("/api/razorpay/order", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ packId }),
        }),
      ]);
      const order = await res.json();
      if (!res.ok) throw new Error(order.error);
      new Razorpay({
        key: order.keyId,
        order_id: order.orderId,
        amount: order.amount,
        currency: order.currency,
        name: "Credits",
        description: `${order.packName} pack`,
        prefill: { email: order.email },
        theme: { color: "#1d4ed8" },
        handler: async (resp: Record<string, string>) => {
          const v = await fetch("/api/razorpay/verify", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify(resp),
          });
          setMsg(v.ok ? "Payment received. Credits added." : "Payment received; credits will appear shortly.");
          router.refresh();
        },
        modal: { ondismiss: () => setBusy(false) },
      }).open();
    } catch (err) {
      setMsg((err as Error).message || "Payment could not start.");
      setBusy(false);
    }
  }

  return (
    <div className="mt-auto">
      <button className="btn-primary w-full" onClick={buy} disabled={busy}>
        {busy ? "Opening…" : "Buy"}
      </button>
      {msg && <p className="mt-2 text-xs text-slate-600">{msg}</p>}
    </div>
  );
}

import { NextResponse } from "next/server";
import { verifyWebhookSignature } from "@/lib/razorpay";
import { fulfilOrder } from "@/lib/payments";

/**
 * Razorpay webhook (payment.captured / order.paid). Backstop for buyers who
 * close the tab before the browser callback runs. Idempotent.
 */
export async function POST(req: Request) {
  const raw = await req.text();
  const signature = req.headers.get("x-razorpay-signature") ?? "";
  if (!verifyWebhookSignature(raw, signature)) {
    return NextResponse.json({ error: "bad signature" }, { status: 400 });
  }
  const event = JSON.parse(raw);
  const payment = event?.payload?.payment?.entity;
  if ((event.event === "payment.captured" || event.event === "order.paid") && payment?.order_id) {
    await fulfilOrder(payment.order_id, payment.id);
  }
  return NextResponse.json({ ok: true });
}

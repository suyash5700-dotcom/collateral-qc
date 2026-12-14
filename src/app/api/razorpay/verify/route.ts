import { NextResponse } from "next/server";
import { getUser } from "@/lib/supabase/server";
import { verifyCheckoutSignature } from "@/lib/razorpay";
import { fulfilOrder } from "@/lib/payments";

/** Called by the browser after Razorpay Checkout succeeds. */
export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  const body = (await req.json()) as {
    razorpay_order_id: string;
    razorpay_payment_id: string;
    razorpay_signature: string;
  };
  if (!verifyCheckoutSignature(body.razorpay_order_id, body.razorpay_payment_id, body.razorpay_signature)) {
    return NextResponse.json({ error: "Payment could not be verified." }, { status: 400 });
  }
  const balance = await fulfilOrder(body.razorpay_order_id, body.razorpay_payment_id);
  return NextResponse.json({ balance });
}

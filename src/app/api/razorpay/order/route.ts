import { NextResponse } from "next/server";
import { getUser } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { findPack } from "@/lib/pricing";
import { razorpay } from "@/lib/razorpay";

export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  const { packId } = (await req.json()) as { packId?: string };
  const pack = packId ? findPack(packId) : undefined;
  if (!pack) return NextResponse.json({ error: "Unknown pack." }, { status: 400 });

  const order = await razorpay().orders.create({
    amount: pack.pricePaise,
    currency: "INR",
    receipt: `${pack.id}-${Date.now()}`,
    notes: { user_id: user.id, pack_id: pack.id },
  });

  const { error } = await createAdminClient().from("payments").insert({
    user_id: user.id,
    pack_id: pack.id,
    credits: pack.credits,
    amount_paise: pack.pricePaise,
    razorpay_order_id: order.id,
  });
  if (error) return NextResponse.json({ error: "Could not start payment." }, { status: 500 });

  return NextResponse.json({
    orderId: order.id,
    amount: pack.pricePaise,
    currency: "INR",
    keyId: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID,
    email: user.email,
    packName: pack.name,
  });
}

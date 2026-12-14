import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Marks a Razorpay order paid and grants its credits. Safe to call more than
 * once (checkout callback and webhook both call it): the ledger's unique
 * index on purchase refs makes the grant idempotent.
 */
export async function fulfilOrder(orderId: string, paymentId: string) {
  const db = createAdminClient();
  const { data: payment, error } = await db
    .from("payments")
    .select("id, user_id, credits, status")
    .eq("razorpay_order_id", orderId)
    .single();
  if (error || !payment) throw new Error(`Unknown order ${orderId}`);

  await db
    .from("payments")
    .update({ status: "paid", razorpay_payment_id: paymentId })
    .eq("id", payment.id);

  const { data: balance, error: grantError } = await db.rpc("grant_credits", {
    p_user: payment.user_id,
    p_amount: payment.credits,
    p_reason: "purchase",
    p_ref: orderId,
  });
  if (grantError) throw grantError;
  return balance as number;
}

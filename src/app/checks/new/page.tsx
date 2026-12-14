import { createClient } from "@/lib/supabase/server";
import { PAGES_PER_CREDIT } from "@/lib/pricing";
import { NewCheckForm } from "./new-check-form";

export const metadata = { title: "New check" };

export default async function NewCheckPage() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  const { data: profile } = await supabase.from("profiles").select("credits").eq("id", auth.user!.id).single();
  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="text-2xl font-bold">New quality check</h1>
      <p className="mt-1 text-sm text-slate-600">
        You have <b>{profile?.credits ?? 0}</b> credits. One credit covers up to {PAGES_PER_CREDIT} pages in total.
      </p>
      <NewCheckForm userId={auth.user!.id} />
    </div>
  );
}

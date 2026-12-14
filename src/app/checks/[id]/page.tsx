import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { QcReport } from "@/lib/qc/schema";
import { StatusBadge } from "@/components/status-badge";
import { Progress } from "./progress";
import { ReportView } from "./report-view";

export default async function CheckPage({ params }: PageProps<"/checks/[id]">) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: check } = await supabase.from("checks").select("*").eq("id", id).single();
  if (!check) notFound();

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{check.title}</h1>
          <p className="text-sm text-slate-500">
            {new Date(check.created_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })} ·{" "}
            {check.credits_spent} credit{check.credits_spent === 1 ? "" : "s"}
          </p>
        </div>
        <StatusBadge status={check.status} />
      </div>

      {(check.status === "queued" || check.status === "running") && <Progress id={id} stage={check.stage} />}
      {check.status === "failed" && (
        <div className="card mt-6 border-red-200 bg-red-50 text-sm text-red-800">
          <p className="font-semibold">This check couldn&apos;t be completed, and your credits have been refunded.</p>
          {check.error && <p className="mt-1 text-red-700">{check.error}</p>}
        </div>
      )}
      {check.status === "completed" && check.report && <ReportView report={check.report as QcReport} />}
    </div>
  );
}

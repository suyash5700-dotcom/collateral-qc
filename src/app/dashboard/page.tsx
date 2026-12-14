import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { StatusBadge } from "@/components/status-badge";
import type { QcReport } from "@/lib/qc/schema";

export const metadata = { title: "My checks" };

export default async function Dashboard() {
  const supabase = await createClient();
  const { data: checks } = await supabase
    .from("checks")
    .select("id, title, status, stage, created_at, credits_spent, report")
    .order("created_at", { ascending: false })
    .limit(100);

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">My checks</h1>
        <Link href="/checks/new" className="btn-primary">
          New check
        </Link>
      </div>

      {!checks?.length ? (
        <div className="card mt-8 text-center">
          <p className="font-semibold">No checks yet</p>
          <p className="mt-1 text-sm text-slate-600">Upload your first brochure or ad to see a full QC report.</p>
          <Link href="/checks/new" className="btn-primary mt-4">
            Start a check
          </Link>
        </div>
      ) : (
        <div className="mt-6 overflow-hidden rounded-xl border border-slate-200 bg-white">
          {checks.map((c) => {
            const report = c.report as QcReport | null;
            return (
              <Link
                key={c.id}
                href={`/checks/${c.id}`}
                className="flex items-center justify-between gap-4 border-b border-slate-100 px-5 py-4 last:border-0 hover:bg-slate-50"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium">{c.title}</p>
                  <p className="text-xs text-slate-500">
                    {new Date(c.created_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
                    {c.status === "running" && c.stage ? ` · ${c.stage}` : ""}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  {report && (
                    <span className="text-sm text-slate-600">
                      {report.counts.critical > 0 && (
                        <b className="text-red-600">{report.counts.critical} critical · </b>
                      )}
                      {report.findings.length} issues
                    </span>
                  )}
                  <StatusBadge status={c.status} />
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}

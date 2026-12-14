"use client";
import { useMemo, useState } from "react";
import { CATEGORIES, SEVERITIES, type QcReport } from "@/lib/qc/schema";

const SEV_STYLE: Record<string, string> = {
  critical: "bg-red-600 text-white",
  major: "bg-orange-500 text-white",
  minor: "bg-amber-200 text-amber-900",
  suggestion: "bg-slate-200 text-slate-700",
};
const CAT_LABEL: Record<string, string> = {
  language: "Language",
  fact: "Fact check",
  drawing: "Drawings",
  compliance: "Compliance",
  consistency: "Consistency",
  design: "Design",
};
const VERDICT: Record<string, { label: string; style: string }> = {
  ready: { label: "Ready to print", style: "bg-green-100 text-green-800" },
  minor_fixes: { label: "Minor fixes needed", style: "bg-amber-100 text-amber-800" },
  needs_revision: { label: "Needs revision", style: "bg-orange-100 text-orange-800" },
  not_ready: { label: "Not ready", style: "bg-red-100 text-red-800" },
};

export function ReportView({ report }: { report: QcReport }) {
  const [sev, setSev] = useState<string>("all");
  const [cat, setCat] = useState<string>("all");
  const shown = useMemo(
    () => report.findings.filter((f) => (sev === "all" || f.severity === sev) && (cat === "all" || f.category === cat)),
    [report, sev, cat],
  );
  const verdict = VERDICT[report.summary.verdict];

  return (
    <div className="mt-6 space-y-6">
      <div className="card grid gap-6 sm:grid-cols-[auto_1fr]">
        <div className="text-center">
          <div className="text-5xl font-bold">{report.score}</div>
          <div className="text-xs uppercase tracking-wide text-slate-500">QC score</div>
          <span className={`mt-2 inline-block rounded-full px-3 py-1 text-xs font-semibold ${verdict.style}`}>{verdict.label}</span>
        </div>
        <div>
          <p className="font-semibold">{report.summary.headline}</p>
          <p className="mt-2 text-sm text-slate-700">{report.summary.summary}</p>
          {report.summary.top_actions.length > 0 && (
            <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm">
              {report.summary.top_actions.map((a, i) => (
                <li key={i}>{a}</li>
              ))}
            </ol>
          )}
          <div className="mt-4 flex flex-wrap gap-2 text-xs">
            {SEVERITIES.map((s) => (
              <span key={s} className={`rounded-full px-2.5 py-1 font-semibold capitalize ${SEV_STYLE[s]}`}>
                {report.counts[s]} {s}
              </span>
            ))}
          </div>
        </div>
      </div>

      <div className="card text-sm">
        <p className="font-semibold">What we reviewed</p>
        <dl className="mt-2 grid gap-x-6 gap-y-1 sm:grid-cols-2">
          <div><dt className="inline text-slate-500">Project: </dt><dd className="inline">{report.extraction.project_name}</dd></div>
          <div><dt className="inline text-slate-500">Developer: </dt><dd className="inline">{report.extraction.developer}</dd></div>
          <div><dt className="inline text-slate-500">Location: </dt><dd className="inline">{report.extraction.location}</dd></div>
          <div><dt className="inline text-slate-500">RERA no.: </dt><dd className="inline">{report.extraction.rera_numbers.join(", ") || "none found"}</dd></div>
          <div><dt className="inline text-slate-500">Type: </dt><dd className="inline">{report.extraction.collateral_type}</dd></div>
          <div><dt className="inline text-slate-500">Claims checked: </dt><dd className="inline">{report.extraction.claims.length}</dd></div>
        </dl>
      </div>

      <div className="no-print flex flex-wrap items-center gap-3">
        <select className="input w-auto" value={sev} onChange={(e) => setSev(e.target.value)}>
          <option value="all">All severities</option>
          {SEVERITIES.map((s) => (
            <option key={s} value={s} className="capitalize">{s}</option>
          ))}
        </select>
        <select className="input w-auto" value={cat} onChange={(e) => setCat(e.target.value)}>
          <option value="all">All categories</option>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>{CAT_LABEL[c]}</option>
          ))}
        </select>
        <span className="text-sm text-slate-500">{shown.length} shown</span>
        <button className="btn-secondary ml-auto" onClick={() => window.print()}>
          Download PDF
        </button>
      </div>

      <div className="space-y-3">
        {shown.map((f) => (
          <article key={f.id} className="card break-inside-avoid p-5">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className={`rounded px-2 py-0.5 font-semibold capitalize ${SEV_STYLE[f.severity]}`}>{f.severity}</span>
              <span className="rounded bg-brand-50 px-2 py-0.5 font-semibold text-brand-700">{CAT_LABEL[f.category]}</span>
              <span className="text-slate-500">
                {f.file}
                {f.page ? ` · page ${f.page}` : ""} · {f.location}
              </span>
              <span className="ml-auto text-slate-400">{f.id} · {f.confidence} confidence</span>
            </div>
            <p className="mt-3 text-sm">
              <span className="text-slate-500">Found: </span>
              <span className="rounded bg-red-50 px-1 font-medium">{f.found}</span>
            </p>
            <p className="mt-2 text-sm">{f.issue}</p>
            <p className="mt-2 text-sm">
              <span className="text-slate-500">Fix: </span>
              <span className="rounded bg-green-50 px-1 font-medium">{f.suggestion}</span>
            </p>
            {f.evidence && <p className="mt-2 text-xs text-slate-500">Evidence: {f.evidence}</p>}
            {f.sources.length > 0 && (
              <ul className="mt-1 space-y-0.5 text-xs">
                {f.sources.map((s, i) => (
                  <li key={i}>
                    <a href={s.url} target="_blank" rel="noopener noreferrer" className="text-brand-600 underline">
                      {s.title || s.url}
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </article>
        ))}
        {shown.length === 0 && <p className="card text-center text-sm text-slate-500">No issues in this filter.</p>}
      </div>

      <details className="card text-sm">
        <summary className="cursor-pointer font-semibold">What was checked and found correct</summary>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          {Object.entries(report.checked).map(([k, items]) => (
            <div key={k}>
              <p className="font-medium capitalize">{k}</p>
              <ul className="mt-1 list-disc pl-5 text-slate-600">
                {items.map((it, i) => (
                  <li key={i}>{it}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </details>
    </div>
  );
}

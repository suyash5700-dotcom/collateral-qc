"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

const STEPS = [
  "Reading your files",
  "Building an inventory of claims and details",
  "Checking language, facts online, drawings and compliance",
  "Writing your report",
];

export function Progress({ id, stage: initial }: { id: string; stage: string | null }) {
  const router = useRouter();
  const [stage, setStage] = useState(initial);

  useEffect(() => {
    const timer = setInterval(async () => {
      const res = await fetch(`/api/checks?id=${id}`);
      if (!res.ok) return;
      const data = await res.json();
      setStage(data.stage);
      if (data.status === "completed" || data.status === "failed") router.refresh();
    }, 5000);
    return () => clearInterval(timer);
  }, [id, router]);

  const current = Math.max(0, STEPS.indexOf(stage ?? ""));
  return (
    <div className="card mt-6">
      <p className="font-semibold">Your check is running. This usually takes 4–10 minutes.</p>
      <p className="text-sm text-slate-500">You can leave this page; the report will be in My checks.</p>
      <ol className="mt-5 space-y-3">
        {STEPS.map((s, i) => (
          <li key={s} className="flex items-center gap-3 text-sm">
            <span
              className={`grid h-6 w-6 place-items-center rounded-full text-xs font-bold ${
                i < current ? "bg-green-500 text-white" : i === current ? "animate-pulse bg-brand-600 text-white" : "bg-slate-200 text-slate-500"
              }`}
            >
              {i < current ? "✓" : i + 1}
            </span>
            <span className={i === current ? "font-medium" : "text-slate-500"}>{s}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

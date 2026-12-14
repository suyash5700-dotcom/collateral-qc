"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

type Role = "collateral" | "drawing" | "reference";
type Picked = { file: File; role: Role };

const ACCEPT = "application/pdf,image/png,image/jpeg,image/webp";
const ROLE_HELP: Record<Role, string> = {
  collateral: "Brochure, ad, hoarding, flyer or artwork to check",
  drawing: "Floor plans, site plan, architectural drawings",
  reference: "Fact sheet, approved copy, price list",
};

function safeName(name: string) {
  return name.replace(/[^a-zA-Z0-9._-]+/g, "_").slice(-120);
}

export function NewCheckForm({ userId }: { userId: string }) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [files, setFiles] = useState<Picked[]>([]);
  const [ctx, setCtx] = useState({ project_name: "", rera_number: "", city: "", notes: "" });
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function add(role: Role, list: FileList | null) {
    if (!list) return;
    setFiles((prev) => [...prev, ...Array.from(list).map((file) => ({ file, role }))]);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!files.some((f) => f.role === "collateral")) return setError("Add at least one collateral file.");
    const big = files.find((f) => f.file.size > 100 * 1024 * 1024);
    if (big) return setError(`${big.file.name} is over 100 MB.`);

    const supabase = createClient();
    const checkId = crypto.randomUUID();
    const uploaded = [];
    try {
      for (const [i, f] of files.entries()) {
        setBusy(`Uploading ${i + 1} of ${files.length}: ${f.file.name}`);
        const path = `${userId}/${checkId}/${i}-${safeName(f.file.name)}`;
        const { error: upErr } = await supabase.storage.from("documents").upload(path, f.file, {
          contentType: f.file.type,
        });
        if (upErr) throw new Error(`Upload failed for ${f.file.name}`);
        uploaded.push({ path, name: f.file.name, role: f.role, mime: f.file.type });
      }
      setBusy("Starting the check…");
      const res = await fetch("/api/checks", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          checkId,
          title: title || files.find((f) => f.role === "collateral")!.file.name,
          files: uploaded,
          context: Object.fromEntries(Object.entries(ctx).filter(([, v]) => v.trim())),
        }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? "Something went wrong.");
      router.push(`/checks/${checkId}`);
    } catch (err) {
      setError((err as Error).message);
      setBusy(null);
    }
  }

  return (
    <form onSubmit={submit} className="mt-6 space-y-6">
      <div className="card space-y-4">
        <div>
          <label className="label" htmlFor="title">
            Name this check
          </label>
          <input
            id="title"
            className="input"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Skyline Towers brochure v3"
          />
        </div>
        {(["collateral", "drawing", "reference"] as Role[]).map((role) => (
          <div key={role}>
            <label className="label capitalize">
              {role === "collateral" ? "Collateral files (required)" : `${role}s (optional)`}
            </label>
            <p className="mb-2 text-xs text-slate-500">{ROLE_HELP[role]} · PDF, PNG, JPG or WebP</p>
            <input
              type="file"
              multiple
              accept={ACCEPT}
              onChange={(e) => {
                add(role, e.target.files);
                e.target.value = "";
              }}
              className="block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-brand-50 file:px-3 file:py-2 file:font-semibold file:text-brand-700"
            />
          </div>
        ))}
        {files.length > 0 && (
          <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 text-sm">
            {files.map((f, i) => (
              <li key={i} className="flex items-center justify-between px-3 py-2">
                <span className="truncate">
                  <span className="mr-2 rounded bg-slate-100 px-1.5 py-0.5 text-xs capitalize text-slate-600">{f.role}</span>
                  {f.file.name}
                </span>
                <button type="button" className="text-xs text-red-600" onClick={() => setFiles(files.filter((_, j) => j !== i))}>
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="card space-y-4">
        <div>
          <p className="font-semibold">Project details (optional, improves accuracy)</p>
          <p className="text-xs text-slate-500">We check the collateral against what you enter here.</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label">Project name</label>
            <input className="input" value={ctx.project_name} onChange={(e) => setCtx({ ...ctx, project_name: e.target.value })} />
          </div>
          <div>
            <label className="label">RERA registration no.</label>
            <input className="input" value={ctx.rera_number} onChange={(e) => setCtx({ ...ctx, rera_number: e.target.value })} />
          </div>
          <div className="sm:col-span-2">
            <label className="label">City / location</label>
            <input className="input" value={ctx.city} onChange={(e) => setCtx({ ...ctx, city: e.target.value })} placeholder="e.g. Baner, Pune" />
          </div>
          <div className="sm:col-span-2">
            <label className="label">Anything else we should know</label>
            <textarea
              className="input min-h-24"
              value={ctx.notes}
              onChange={(e) => setCtx({ ...ctx, notes: e.target.value })}
              placeholder="e.g. Possession date is Dec 2028. Tower C is not launched yet."
            />
          </div>
        </div>
      </div>

      {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      <button className="btn-primary w-full py-3 text-base" disabled={!!busy}>
        {busy ?? "Run quality check"}
      </button>
    </form>
  );
}

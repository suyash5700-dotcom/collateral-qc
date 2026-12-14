"use client";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

export function LoginForm({ next }: { next: string }) {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const supabase = createClient();
  const redirectTo = `${typeof window !== "undefined" ? window.location.origin : ""}/auth/callback?next=${encodeURIComponent(next)}`;

  async function google() {
    await supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo } });
  }

  async function magicLink(e: React.FormEvent) {
    e.preventDefault();
    setState("sending");
    const { error } = await supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: redirectTo } });
    setState(error ? "error" : "sent");
  }

  return (
    <div className="mt-6 space-y-4">
      <button onClick={google} className="btn-secondary w-full py-3">
        Continue with Google
      </button>
      <div className="flex items-center gap-3 text-xs text-slate-400">
        <span className="h-px flex-1 bg-slate-200" /> or <span className="h-px flex-1 bg-slate-200" />
      </div>
      {state === "sent" ? (
        <p className="rounded-lg bg-green-50 p-3 text-sm text-green-800">
          Check your inbox at <b>{email}</b> for a sign-in link.
        </p>
      ) : (
        <form onSubmit={magicLink} className="space-y-3">
          <label className="label" htmlFor="email">
            Work email
          </label>
          <input
            id="email"
            type="email"
            required
            className="input"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@company.com"
          />
          <button className="btn-primary w-full py-3" disabled={state === "sending"}>
            {state === "sending" ? "Sending…" : "Email me a sign-in link"}
          </button>
          {state === "error" && <p className="text-sm text-red-600">Couldn&apos;t send the link. Try again.</p>}
        </form>
      )}
    </div>
  );
}

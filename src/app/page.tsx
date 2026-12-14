import Link from "next/link";
import { CREDIT_PACKS, PAGES_PER_CREDIT, formatINR } from "@/lib/pricing";

const CHECKS = [
  {
    title: "Language & basic errors",
    body: "Spelling, grammar, punctuation, inconsistent names, units, phone numbers and figures that change from page to page.",
  },
  {
    title: "Facts verified online",
    body: "RERA registration, distances to landmarks, metro lines, awards and certifications checked against live web sources, with links.",
  },
  {
    title: "Drawings cross-check",
    body: "Carpet areas, room labels, unit mix, tower and floor counts compared against your architectural drawings.",
  },
  {
    title: "RERA & ASCI compliance",
    body: "RERA number and QR code, carpet-area disclosure, 'artist's impression' tags, disclaimers and risky absolute claims.",
  },
];

export default function Home() {
  return (
    <div>
      <section className="mx-auto max-w-6xl px-4 py-16 sm:py-24">
        <p className="mb-4 inline-block rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700">
          Built for real-estate marketing teams and agencies
        </p>
        <h1 className="max-w-3xl text-4xl font-bold tracking-tight sm:text-5xl">
          Catch every error in your brochure before it goes to print.
        </h1>
        <p className="mt-5 max-w-2xl text-lg text-slate-600">
          Upload a brochure, print ad or artwork with its floor plans. In a few minutes you get a page-by-page report
          of typos, wrong facts, area mismatches and RERA gaps, each with the fix.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href="/login" className="btn-primary px-6 py-3 text-base">
            Start free – 2 checks on us
          </Link>
          <Link href="#how" className="btn-secondary px-6 py-3 text-base">
            How it works
          </Link>
        </div>
      </section>

      <section id="how" className="border-y border-slate-200 bg-white py-16">
        <div className="mx-auto max-w-6xl px-4">
          <h2 className="text-2xl font-bold">Four deep checks on every upload</h2>
          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {CHECKS.map((c) => (
              <div key={c.title} className="card">
                <h3 className="font-semibold">{c.title}</h3>
                <p className="mt-2 text-sm text-slate-600">{c.body}</p>
              </div>
            ))}
          </div>
          <ol className="mt-12 grid gap-6 text-sm sm:grid-cols-3">
            <li>
              <span className="font-semibold text-brand-700">1. Upload</span>
              <p className="text-slate-600">PDFs or images of the collateral, plus drawings and fact sheets if you have them.</p>
            </li>
            <li>
              <span className="font-semibold text-brand-700">2. AI review</span>
              <p className="text-slate-600">Every page is read, facts are researched online and figures are compared to the drawings.</p>
            </li>
            <li>
              <span className="font-semibold text-brand-700">3. Fix & print</span>
              <p className="text-slate-600">A prioritised report with page numbers, quotes and suggested corrections. Download as PDF.</p>
            </li>
          </ol>
        </div>
      </section>

      <section id="pricing" className="mx-auto max-w-6xl px-4 py-16">
        <h2 className="text-2xl font-bold">Simple credit packs</h2>
        <p className="mt-2 text-slate-600">
          One credit checks up to {PAGES_PER_CREDIT} pages of collateral and drawings. New accounts get 2 free credits.
        </p>
        <div className="mt-8 grid gap-6 sm:grid-cols-3">
          {CREDIT_PACKS.map((p) => (
            <div key={p.id} className="card">
              <h3 className="font-semibold">{p.name}</h3>
              <p className="mt-1 text-sm text-slate-500">{p.blurb}</p>
              <p className="mt-4 text-3xl font-bold">{formatINR(p.pricePaise)}</p>
              <p className="text-sm text-slate-600">
                {p.credits} credits · {formatINR(p.pricePaise / p.credits)} per check
              </p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

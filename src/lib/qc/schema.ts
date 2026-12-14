import { z } from "zod/v4";

export const CATEGORIES = ["language", "fact", "drawing", "compliance", "consistency", "design"] as const;
export const SEVERITIES = ["critical", "major", "minor", "suggestion"] as const;

export const SourceSchema = z.object({
  title: z.string(),
  url: z.string(),
});

export const FindingSchema = z.object({
  category: z.enum(CATEGORIES),
  severity: z.enum(SEVERITIES),
  file: z.string().describe("File name the issue is in"),
  page: z.number().int().nullable().describe("1-based page number, null for single images"),
  location: z.string().describe("Where on the page, e.g. 'top-right headline', 'floor plan caption, Tower B'"),
  found: z.string().describe("The exact text or detail as it appears in the collateral"),
  issue: z.string().describe("What is wrong and why, in one or two plain sentences"),
  suggestion: z.string().describe("The corrected text or the action to take"),
  evidence: z.string().describe("What it was checked against: a drawing, another page, a website, a rule"),
  sources: z.array(SourceSchema).describe("Web pages used as evidence; empty if none"),
  confidence: z.enum(["high", "medium", "low"]),
});
export type Finding = z.infer<typeof FindingSchema>;

export const FindingsSchema = z.object({
  findings: z.array(FindingSchema),
  checked: z.array(z.string()).describe("Short list of what was checked and found correct, so the user knows it was covered"),
});
export type Findings = z.infer<typeof FindingsSchema>;

export const ExtractionSchema = z.object({
  project_name: z.string(),
  developer: z.string(),
  location: z.string(),
  rera_numbers: z.array(z.string()),
  page_count: z.number().int(),
  collateral_type: z.string().describe("brochure, print ad, hoarding, flyer, social post, etc."),
  claims: z.array(
    z.object({
      file: z.string(),
      page: z.number().int().nullable(),
      text: z.string(),
      kind: z.enum(["distance", "area", "price", "amenity", "specification", "configuration", "legal", "award", "connectivity", "other"]),
      verifiable_online: z.boolean(),
    }),
  ),
  unit_types: z.array(
    z.object({
      name: z.string(),
      carpet_area: z.string(),
      other_areas: z.string(),
      pages: z.string(),
    }),
  ),
  drawings_summary: z.string().describe("What the attached drawings show, or 'none provided'"),
});
export type Extraction = z.infer<typeof ExtractionSchema>;

export const SummarySchema = z.object({
  verdict: z.enum(["ready", "minor_fixes", "needs_revision", "not_ready"]),
  headline: z.string(),
  summary: z.string().describe("3-5 sentence executive summary for the marketing manager"),
  top_actions: z.array(z.string()).describe("Most important fixes, in order"),
});
export type Summary = z.infer<typeof SummarySchema>;

export type QcReport = {
  extraction: Extraction;
  summary: Summary;
  score: number;
  counts: Record<(typeof SEVERITIES)[number], number>;
  findings: (Finding & { id: string })[];
  checked: Record<string, string[]>;
};

import { inngest, QC_REQUESTED } from "./client";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  addUsage,
  deleteAnthropicFiles,
  emptyUsage,
  runPlain,
  runStage,
  uploadToAnthropic,
  type QcFile,
  type Usage,
} from "@/lib/qc/claude";
import {
  COMPLIANCE_TASK,
  EXTRACT_TASK,
  LANGUAGE_TASK,
  drawingTask,
  factTask,
  summaryPrompt,
} from "@/lib/qc/prompts";
import {
  ExtractionSchema,
  FindingsSchema,
  SEVERITIES,
  SummarySchema,
  type Finding,
  type Findings,
  type QcReport,
} from "@/lib/qc/schema";

type StoredFile = { path: string; name: string; role: QcFile["role"]; mime: string; pages: number };

const SEVERITY_WEIGHT = { critical: 15, major: 6, minor: 2, suggestion: 0 } as const;

async function setStage(checkId: string, stage: string, status = "running") {
  await createAdminClient().from("checks").update({ stage, status }).eq("id", checkId);
}

export const runCheck = inngest.createFunction(
  {
    id: "run-quality-check",
    triggers: [{ event: QC_REQUESTED }],
    retries: 2,
    concurrency: { limit: 10 },
    onFailure: async ({ event, error }) => {
      const checkId: string = event.data.event.data.checkId;
      const db = createAdminClient();
      const { data: check } = await db.from("checks").select("user_id, credits_spent").eq("id", checkId).single();
      await db
        .from("checks")
        .update({ status: "failed", stage: null, error: error.message.slice(0, 500) })
        .eq("id", checkId);
      if (check?.credits_spent) {
        await db.rpc("grant_credits", {
          p_user: check.user_id,
          p_amount: check.credits_spent,
          p_reason: "refund",
          p_ref: checkId,
        });
      }
    },
  },
  async ({ event, step }) => {
    const checkId: string = event.data.checkId;

    const prepared = await step.run("upload-files", async () => {
      const db = createAdminClient();
      const { data: check, error } = await db.from("checks").select("*").eq("id", checkId).single();
      if (error || !check) throw new Error(`Check ${checkId} not found`);
      await setStage(checkId, "Reading your files");
      const files: QcFile[] = [];
      for (const f of check.files as StoredFile[]) {
        const { data: blob, error: dlError } = await db.storage.from("documents").download(f.path);
        if (dlError || !blob) throw new Error(`Could not read ${f.name}`);
        const id = await uploadToAnthropic(await blob.arrayBuffer(), f.name, f.mime);
        files.push({ name: f.name, role: f.role, mime: f.mime, anthropicFileId: id });
      }
      return { files, ctx: check.context as Record<string, string> };
    });
    const { files, ctx } = prepared;

    const extraction = await step.run("extract", async () => {
      await setStage(checkId, "Building an inventory of claims and details");
      return runStage({ files, ctx, task: EXTRACT_TASK, schema: ExtractionSchema, effort: "high" });
    });
    const inventory = JSON.stringify(extraction.data, null, 1);
    const hasDrawings = files.some((f) => f.role !== "collateral");

    await step.run("mark-checks-started", () =>
      setStage(checkId, "Checking language, facts online, drawings and compliance"),
    );

    const empty = { data: { findings: [], checked: ["No drawings or reference files provided"] } as Findings, usage: emptyUsage() };
    const [language, facts, drawings, compliance] = await Promise.all([
      step.run("check-language", () => runStage({ files, ctx, task: LANGUAGE_TASK, schema: FindingsSchema })),
      step.run("check-facts", () => runStage({ files, ctx, task: factTask(inventory), schema: FindingsSchema })),
      hasDrawings
        ? step.run("check-drawings", () =>
            runStage({ files, ctx, task: drawingTask(inventory), schema: FindingsSchema, effort: "xhigh" }),
          )
        : Promise.resolve(empty),
      step.run("check-compliance", () => runStage({ files, ctx, task: COMPLIANCE_TASK, schema: FindingsSchema })),
    ]);

    const report = await step.run("write-report", async () => {
      await setStage(checkId, "Writing your report");
      const order = Object.fromEntries(SEVERITIES.map((s, i) => [s, i]));
      const all: Finding[] = [language, facts, drawings, compliance].flatMap((r) => r.data.findings);
      all.sort((a, b) => order[a.severity] - order[b.severity] || (a.page ?? 0) - (b.page ?? 0));
      const findings = all.map((f, i) => ({ ...f, id: `F${String(i + 1).padStart(3, "0")}` }));

      const counts = Object.fromEntries(SEVERITIES.map((s) => [s, 0])) as QcReport["counts"];
      findings.forEach((f) => counts[f.severity]++);
      const score = Math.max(
        0,
        100 - SEVERITIES.reduce((sum, s) => sum + counts[s] * SEVERITY_WEIGHT[s], 0),
      );

      const summary = await runPlain(summaryPrompt(JSON.stringify(findings), inventory), SummarySchema);

      const usage: Usage = [extraction, language, facts, drawings, compliance, summary]
        .map((r) => r.usage)
        .reduce(addUsage, emptyUsage());

      const result: QcReport = {
        extraction: extraction.data,
        summary: summary.data,
        score,
        counts,
        findings,
        checked: {
          language: language.data.checked,
          facts: facts.data.checked,
          drawings: drawings.data.checked,
          compliance: compliance.data.checked,
        },
      };
      await createAdminClient()
        .from("checks")
        .update({
          status: "completed",
          stage: null,
          report: result,
          usage,
          completed_at: new Date().toISOString(),
        })
        .eq("id", checkId);
      return { score, findings: findings.length, cost_usd: usage.cost_usd };
    });

    await step.run("cleanup", () => deleteAnthropicFiles(files.map((f) => f.anthropicFileId)));
    return report;
  },
);

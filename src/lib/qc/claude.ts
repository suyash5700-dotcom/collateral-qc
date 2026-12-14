import "server-only";
import Anthropic, { toFile } from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import type { z } from "zod/v4";
import { DOCS_INTRO, SYSTEM, contextBlock } from "./prompts";

export const MODEL = process.env.QC_MODEL || "claude-opus-5-5";

// Per-million-token prices for cost tracking (Claude Opus 5.5, first-party API).
const PRICE = { input: 4, output: 20, cacheWrite: 5, cacheRead: 0.2, perSearch: 0.01 };

let _client: Anthropic | null = null;
export function claude() {
  _client ??= new Anthropic({ maxRetries: 4, timeout: 15 * 60 * 1000 });
  return _client;
}

export type QcFile = {
  name: string;
  role: "collateral" | "drawing" | "reference";
  mime: string;
  anthropicFileId: string;
};

export type Usage = {
  input_tokens: number;
  output_tokens: number;
  cache_creation_input_tokens: number;
  cache_read_input_tokens: number;
  web_search_requests: number;
  cost_usd: number;
};

export function emptyUsage(): Usage {
  return {
    input_tokens: 0,
    output_tokens: 0,
    cache_creation_input_tokens: 0,
    cache_read_input_tokens: 0,
    web_search_requests: 0,
    cost_usd: 0,
  };
}

export function addUsage(a: Usage, b: Usage): Usage {
  const out = emptyUsage();
  for (const k of Object.keys(out) as (keyof Usage)[]) out[k] = a[k] + b[k];
  return out;
}

function usageOf(u: Anthropic.Beta.BetaUsage): Usage {
  const usage: Usage = {
    input_tokens: u.input_tokens ?? 0,
    output_tokens: u.output_tokens ?? 0,
    cache_creation_input_tokens: u.cache_creation_input_tokens ?? 0,
    cache_read_input_tokens: u.cache_read_input_tokens ?? 0,
    web_search_requests: u.server_tool_use?.web_search_requests ?? 0,
    cost_usd: 0,
  };
  usage.cost_usd =
    (usage.input_tokens * PRICE.input +
      usage.output_tokens * PRICE.output +
      usage.cache_creation_input_tokens * PRICE.cacheWrite +
      usage.cache_read_input_tokens * PRICE.cacheRead) /
      1_000_000 +
    usage.web_search_requests * PRICE.perSearch;
  return usage;
}

/** Uploads one file to the Anthropic Files API (expires after a day). */
export async function uploadToAnthropic(data: ArrayBuffer, name: string, mime: string) {
  const meta = await claude().files.upload({
    file: await toFile(Buffer.from(data), name, { type: mime }),
    expires_in_seconds: 86_400,
  });
  return meta.id;
}

export async function deleteAnthropicFiles(ids: string[]) {
  await Promise.allSettled(ids.map((id) => claude().files.delete(id)));
}

/**
 * The shared, cacheable start of every request: intro, every file, then the
 * client's context. A cache breakpoint sits on the last block so later stages
 * re-read the files at the cache-read price.
 */
function documentPrefix(files: QcFile[], ctx: Parameters<typeof contextBlock>[0]) {
  const blocks: Anthropic.Beta.BetaContentBlockParam[] = [{ type: "text", text: DOCS_INTRO }];
  files.forEach((f, i) => {
    blocks.push({ type: "text", text: `File ${i + 1}: "${f.name}" (role: ${f.role})` });
    if (f.mime === "application/pdf") {
      blocks.push({ type: "document", title: f.name, source: { type: "file", file_id: f.anthropicFileId } });
    } else {
      blocks.push({ type: "image", source: { type: "file", file_id: f.anthropicFileId } });
    }
  });
  blocks.push({ type: "text", text: contextBlock(ctx), cache_control: { type: "ephemeral", ttl: "1h" } });
  return blocks;
}

// Same tool list on every stage keeps the cached prefix identical.
const TOOLS: Anthropic.Beta.BetaToolUnion[] = [
  { type: "web_search_20260318", name: "web_search", max_uses: 25, user_location: { type: "approximate", country: "IN" } },
  { type: "web_fetch_20260318", name: "web_fetch", max_uses: 15 },
];

export class QcModelError extends Error {}

/**
 * Runs one pipeline stage against the shared document prefix and returns
 * output validated against `schema`.
 */
export async function runStage<S extends z.ZodType>(opts: {
  files: QcFile[];
  ctx: Parameters<typeof contextBlock>[0];
  task: string;
  schema: S;
  effort?: "low" | "medium" | "high" | "xhigh";
}): Promise<{ data: z.infer<S>; usage: Usage }> {
  const messages: Anthropic.Beta.BetaMessageParam[] = [
    { role: "user", content: [...documentPrefix(opts.files, opts.ctx), { type: "text", text: opts.task }] },
  ];
  let usage = emptyUsage();

  // pause_turn: long server-tool turns pause; send them back to continue.
  for (let round = 0; round < 6; round++) {
    const message = await claude()
      .beta.messages.stream({
        model: MODEL,
        max_tokens: 64_000,
        system: SYSTEM,
        tools: TOOLS,
        messages,
        output_config: { effort: opts.effort ?? "high", format: zodOutputFormat(opts.schema) },
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
      })
      .finalMessage();
    usage = addUsage(usage, usageOf(message.usage));

    if (message.stop_reason === "pause_turn") {
      messages.push({ role: "assistant", content: message.content });
      continue;
    }
    if (message.stop_reason === "refusal") {
      throw new QcModelError(`The model declined this file (${message.stop_details?.category ?? "unspecified"}).`);
    }
    if (message.stop_reason === "max_tokens") {
      throw new QcModelError("The review ran out of output space. Try splitting the file.");
    }

    const text = message.content
      .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
      .map((b) => b.text)
      .join("")
      .trim();
    const parsed = opts.schema.safeParse(JSON.parse(text));
    if (!parsed.success) throw new QcModelError(`Unexpected output shape: ${parsed.error.message}`);
    return { data: parsed.data, usage };
  }
  throw new QcModelError("The review did not finish after several continuations.");
}

/** A small request with no documents (used for the executive summary). */
export async function runPlain<S extends z.ZodType>(prompt: string, schema: S) {
  const message = await claude()
    .beta.messages.stream({
      model: MODEL,
      max_tokens: 16_000,
      system: SYSTEM,
      messages: [{ role: "user", content: prompt }],
      output_config: { effort: "low", format: zodOutputFormat(schema) },
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
    })
    .finalMessage();
  const text = message.content
    .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
    .map((b) => b.text)
    .join("");
  const parsed = schema.safeParse(JSON.parse(text));
  if (!parsed.success) throw new QcModelError(`Unexpected summary shape: ${parsed.error.message}`);
  return { data: parsed.data as z.infer<S>, usage: usageOf(message.usage) };
}

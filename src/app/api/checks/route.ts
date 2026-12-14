import { NextResponse } from "next/server";
import { PDFDocument } from "pdf-lib";
import { z } from "zod/v4";
import { getUser } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { creditsForPages } from "@/lib/pricing";
import { inngest, QC_REQUESTED } from "@/inngest/client";

export const maxDuration = 60;

const ALLOWED = ["application/pdf", "image/png", "image/jpeg", "image/webp", "image/gif"];

const Body = z.object({
  checkId: z.uuid(),
  title: z.string().min(1).max(200),
  files: z
    .array(
      z.object({
        path: z.string(),
        name: z.string().max(255),
        role: z.enum(["collateral", "drawing", "reference"]),
        mime: z.string(),
      }),
    )
    .min(1)
    .max(20),
  context: z.object({
    project_name: z.string().max(200).optional(),
    rera_number: z.string().max(100).optional(),
    city: z.string().max(200).optional(),
    notes: z.string().max(2000).optional(),
  }),
});

export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Please sign in." }, { status: 401 });

  const parsed = Body.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  const { checkId, title, files, context } = parsed.data;

  if (!files.some((f) => f.role === "collateral")) {
    return NextResponse.json({ error: "Add at least one collateral file." }, { status: 400 });
  }
  const prefix = `${user.id}/${checkId}/`;
  if (files.some((f) => !f.path.startsWith(prefix) || !ALLOWED.includes(f.mime))) {
    return NextResponse.json({ error: "Unsupported file." }, { status: 400 });
  }

  // Count pages server-side so the price can't be tampered with.
  const db = createAdminClient();
  const counted = [];
  for (const f of files) {
    let pages = 1;
    if (f.mime === "application/pdf") {
      const { data, error } = await db.storage.from("documents").download(f.path);
      if (error || !data) return NextResponse.json({ error: `Upload of ${f.name} not found.` }, { status: 400 });
      try {
        const pdf = await PDFDocument.load(await data.arrayBuffer(), { ignoreEncryption: true, updateMetadata: false });
        pages = pdf.getPageCount();
      } catch {
        return NextResponse.json({ error: `${f.name} isn't a readable PDF.` }, { status: 400 });
      }
      if (pages > 300) return NextResponse.json({ error: `${f.name} has over 300 pages.` }, { status: 400 });
    }
    counted.push({ ...f, pages });
  }
  const totalPages = counted.reduce((n, f) => n + f.pages, 0);
  const credits = creditsForPages(totalPages);

  const { error: insertError } = await db.from("checks").insert({
    id: checkId,
    user_id: user.id,
    title,
    files: counted,
    context,
    credits_spent: credits,
    stage: "Queued",
  });
  if (insertError) return NextResponse.json({ error: "Could not create the check." }, { status: 500 });

  const { error: spendError } = await db.rpc("spend_credits", { p_user: user.id, p_amount: credits, p_ref: checkId });
  if (spendError) {
    await db.from("checks").delete().eq("id", checkId);
    const insufficient = spendError.message.includes("INSUFFICIENT_CREDITS");
    return NextResponse.json(
      { error: insufficient ? `This check needs ${credits} credit(s). Please top up.` : "Could not reserve credits." },
      { status: insufficient ? 402 : 500 },
    );
  }

  await inngest.send({ name: QC_REQUESTED, data: { checkId } });
  return NextResponse.json({ checkId, credits, totalPages });
}

/** Lightweight status poll for the report page. */
export async function GET(req: Request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  const id = new URL(req.url).searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });
  const { data } = await createAdminClient()
    .from("checks")
    .select("status, stage")
    .eq("id", id)
    .eq("user_id", user.id)
    .single();
  return NextResponse.json(data ?? { status: "missing" });
}

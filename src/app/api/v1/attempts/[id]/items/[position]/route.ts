import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/server/db/db";
import { requireUser, isResponse, handleError, guardMutation } from "@/server/api";
import { getItem, saveResponse } from "@/server/services/attempts";

const SaveSchema = z
  .object({
    optionId: z.enum(["a", "b", "c", "d", "e"]).nullable().optional(),
    flagged: z.boolean().optional(),
    confidence: z.number().int().min(1).max(5).nullable().optional(),
    expectedRevision: z.number().int().min(0),
    requestId: z.string().min(4),
  })
  .strict();

// PUT sesuai kontrak PRD §8 (alias dari /save).
export async function PUT(req: Request, { params }: { params: Promise<{ id: string; position: string }> }) {
  const csrf = guardMutation(req);
  if (csrf) return csrf;
  const user = await requireUser();
  if (isResponse(user)) return user;
  try {
    const { id, position } = await params;
    const body = SaveSchema.parse(await req.json());
    return NextResponse.json(saveResponse(getDb(), user.id, id, parseInt(position, 10), body));
  } catch (e) {
    return handleError(e);
  }
}

export async function GET(_req: Request, { params }: { params: Promise<{ id: string; position: string }> }) {
  const user = await requireUser();
  if (isResponse(user)) return user;
  try {
    const { id, position } = await params;
    return NextResponse.json(getItem(getDb(), user.id, id, parseInt(position, 10)));
  } catch (e) {
    return handleError(e);
  }
}

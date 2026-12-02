import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/server/db/db";
import { requireUser, isResponse, guardMutation, handleError } from "@/server/api";
import { saveResponse } from "@/server/services/attempts";

const SaveSchema = z
  .object({
    optionId: z.enum(["a", "b", "c", "d", "e"]).nullable().optional(),
    flagged: z.boolean().optional(),
    confidence: z.number().int().min(1).max(5).nullable().optional(),
    expectedRevision: z.number().int().min(0),
    requestId: z.string().min(4),
  })
  .strict();

export async function PUT(req: Request, { params }: { params: Promise<{ id: string; position: string }> }) {
  const csrf = guardMutation(req);
  if (csrf) return csrf;
  const user = await requireUser();
  if (isResponse(user)) return user;
  try {
    const { id, position } = await params;
    const body = SaveSchema.parse(await req.json());
    const result = saveResponse(getDb(), user.id, id, parseInt(position, 10), body);
    return NextResponse.json(result);
  } catch (e) {
    return handleError(e);
  }
}

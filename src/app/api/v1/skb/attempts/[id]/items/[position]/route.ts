import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/server/db/db";
import { requireUser, isResponse, guardMutation, handleError } from "@/server/api";
import { getSkbItem, saveSkbResponse } from "@/server/services/skb";

const SaveSchema = z
  .object({
    optionId: z.enum(["a", "b", "c", "d", "e"]).nullable().optional(),
    flagged: z.boolean().optional(),
    expectedRevision: z.number().int().min(0),
    requestId: z.string().min(4),
  })
  .strict();

const NO_STORE = { "Cache-Control": "no-store" };

export async function GET(_req: Request, { params }: { params: Promise<{ id: string; position: string }> }) {
  const user = await requireUser();
  if (isResponse(user)) return user;
  try {
    const { id, position } = await params;
    return NextResponse.json(getSkbItem(getDb(), user.id, id, parseInt(position, 10)), { headers: NO_STORE });
  } catch (e) {
    return handleError(e);
  }
}

export async function PUT(req: Request, { params }: { params: Promise<{ id: string; position: string }> }) {
  const csrf = guardMutation(req);
  if (csrf) return csrf;
  const user = await requireUser();
  if (isResponse(user)) return user;
  try {
    const { id, position } = await params;
    const body = SaveSchema.parse(await req.json());
    return NextResponse.json(saveSkbResponse(getDb(), user.id, id, parseInt(position, 10), body), { headers: NO_STORE });
  } catch (e) {
    return handleError(e);
  }
}

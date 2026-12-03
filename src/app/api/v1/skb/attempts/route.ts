import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/server/db/db";
import { requireUser, isResponse, guardMutation, handleError } from "@/server/api";
import { createSkbAttempt, listSkbAttempts } from "@/server/services/skb";

const CreateSchema = z
  .object({
    mode: z.enum(["practice", "timed_practice", "simulation"]),
    trackRevisionId: z.string().min(1),
    topicId: z.string().min(1).optional(),
    count: z.number().int().min(1).max(200).optional(),
    requestId: z.string().min(4).optional(),
  })
  .strict();

const NO_STORE = { "Cache-Control": "no-store" };

export async function POST(req: Request) {
  const csrf = guardMutation(req);
  if (csrf) return csrf;
  const user = await requireUser();
  if (isResponse(user)) return user;
  try {
    const body = CreateSchema.parse(await req.json());
    const result = createSkbAttempt(getDb(), user.id, body);
    return NextResponse.json(result, { status: 201, headers: NO_STORE });
  } catch (e) {
    return handleError(e);
  }
}

export async function GET() {
  const user = await requireUser();
  if (isResponse(user)) return user;
  try {
    return NextResponse.json({ attempts: listSkbAttempts(getDb(), user.id) }, { headers: NO_STORE });
  } catch (e) {
    return handleError(e);
  }
}

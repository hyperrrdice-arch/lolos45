import { NextResponse } from "next/server";
import { getDb } from "@/server/db/db";
import { requireUser, isResponse, guardMutation, handleError, jsonError } from "@/server/api";
import { commitImport } from "@/server/services/importer";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const csrf = guardMutation(req);
  if (csrf) return csrf;
  const user = await requireUser();
  if (isResponse(user)) return user;
  if (!user.isAdmin) return jsonError(403, "FORBIDDEN", "Hanya admin");
  try {
    const { id } = await params;
    return NextResponse.json(commitImport(getDb(), id));
  } catch (e) {
    return handleError(e);
  }
}

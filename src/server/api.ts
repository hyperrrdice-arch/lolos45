import "server-only";
import { NextResponse } from "next/server";
import { currentUser, sameOrigin, type SessionUser } from "./auth/session";
import { ServiceError } from "./services/attempts";

export function jsonError(status: number, code: string, message: string, details?: unknown) {
  return NextResponse.json(
    { error: { code, message, requestId: `req_${Math.random().toString(36).slice(2, 10)}`, ...(details !== undefined ? { details } : {}) } },
    { status },
  );
}

export async function requireUser(): Promise<SessionUser | NextResponse> {
  const user = await currentUser();
  if (!user) return jsonError(401, "UNAUTHENTICATED", "Sesi tidak ada atau sudah berakhir");
  return user;
}

export function isResponse(x: unknown): x is NextResponse {
  return x instanceof NextResponse;
}

export function guardMutation(req: Request): NextResponse | null {
  if (!sameOrigin(req)) return jsonError(403, "CSRF", "Origin tidak diizinkan");
  return null;
}

export function handleError(e: unknown): NextResponse {
  if (e instanceof ServiceError) return jsonError(e.status, e.code, e.message, e.details);
  if (e instanceof Error) return jsonError(400, "BAD_REQUEST", e.message);
  return jsonError(500, "INTERNAL", "Terjadi kesalahan");
}

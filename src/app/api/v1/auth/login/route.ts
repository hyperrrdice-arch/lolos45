import { NextResponse } from "next/server";
import { getDb } from "@/server/db/db";
import { verifyPassword } from "@/server/auth/password";
import { createSession, loginLocked, recordLoginFailure, clearLoginFailures } from "@/server/auth/session";
import { jsonError, guardMutation } from "@/server/api";

export async function POST(req: Request) {
  const csrf = guardMutation(req);
  if (csrf) return csrf;
  const body = (await req.json().catch(() => null)) as { login?: string; password?: string } | null;
  if (!body?.login || !body?.password) return jsonError(400, "BAD_REQUEST", "Login dan kata sandi wajib diisi");
  const key = `${body.login.toLowerCase()}:${req.headers.get("x-forwarded-for") ?? "local"}`;
  if (loginLocked(key)) return jsonError(429, "LOCKED", "Akun dikunci sementara karena terlalu banyak percobaan gagal. Coba lagi dalam 15 menit.");
  const user = getDb().prepare("SELECT id, login, password_hash FROM users WHERE login=?").get(body.login) as
    | { id: string; login: string; password_hash: string }
    | undefined;
  // Pesan generik yang sama untuk login tidak terdaftar dan sandi salah.
  if (!user || !verifyPassword(body.password, user.password_hash)) {
    recordLoginFailure(key);
    return jsonError(401, "INVALID_CREDENTIALS", "Login atau kata sandi salah");
  }
  clearLoginFailures(key);
  await createSession(user.id);
  return NextResponse.json({ user: { id: user.id, login: user.login } });
}

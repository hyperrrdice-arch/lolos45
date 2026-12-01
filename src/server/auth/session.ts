import "server-only";
import { cookies } from "next/headers";
import { getDb } from "../db/db";
import { hashToken, newId, newSessionToken } from "./password";

export const SESSION_COOKIE = "lolos45_session";
const SESSION_DAYS = 30;

// Throttle login sederhana per login+ip (in-memory, instance tunggal).
const failures = new Map<string, { count: number; lockedUntil: number }>();
export function loginLocked(key: string): boolean {
  const f = failures.get(key);
  return !!f && f.lockedUntil > Date.now();
}
export function recordLoginFailure(key: string): void {
  const f = failures.get(key) ?? { count: 0, lockedUntil: 0 };
  f.count += 1;
  if (f.count >= 5) {
    f.lockedUntil = Date.now() + 15 * 60 * 1000;
    f.count = 0;
  }
  failures.set(key, f);
}
export function clearLoginFailures(key: string): void {
  failures.delete(key);
}

export async function createSession(userId: string): Promise<void> {
  const token = newSessionToken();
  const now = new Date();
  const expires = new Date(now.getTime() + SESSION_DAYS * 86400000);
  getDb()
    .prepare("INSERT INTO sessions(id, token_hash, user_id, expires_at, created_at) VALUES (?,?,?,?,?)")
    .run(newId("ses_"), hashToken(token), userId, expires.toISOString(), now.toISOString());
  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires,
  });
}

export interface SessionUser {
  id: string;
  login: string;
  isAdmin: boolean;
}

export async function currentUser(): Promise<SessionUser | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const row = getDb()
    .prepare(
      `SELECT u.id, u.login, u.is_admin FROM sessions s JOIN users u ON u.id=s.user_id
       WHERE s.token_hash=? AND s.revoked_at IS NULL AND s.expires_at > ?`,
    )
    .get(hashToken(token), new Date().toISOString()) as { id: string; login: string; is_admin: number } | undefined;
  if (!row) return null;
  return { id: row.id, login: row.login, isAdmin: row.is_admin === 1 };
}

export async function revokeSession(): Promise<void> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) {
    getDb().prepare("UPDATE sessions SET revoked_at=? WHERE token_hash=?").run(new Date().toISOString(), hashToken(token));
  }
  store.delete(SESSION_COOKIE);
}

/** CSRF: state-changing API wajib Origin seasal. */
export function sameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return true; // non-browser client (CLI/tes) — sesi cookie tetap wajib
  const appOrigin = process.env.APP_ORIGIN || "http://localhost:3000";
  try {
    return new URL(origin).origin === new URL(appOrigin).origin || new URL(origin).host === new URL(req.url).host;
  } catch {
    return false;
  }
}

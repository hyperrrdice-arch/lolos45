import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/server/db/db";
import { requireUser, isResponse, guardMutation, handleError } from "@/server/api";
import { askTutor, usageToday, type TutorMode } from "@/server/services/tutor";
import { llmConfig } from "@/server/llm/adapter";
import { newId } from "@/server/auth/password";

const Body = z
  .object({
    threadId: z.string().nullable().optional(),
    topicId: z.string().nullable().optional(),
    questionId: z.string().nullable().optional(),
    selectedOptionId: z.enum(["a", "b", "c", "d", "e"]).nullable().optional(),
    mode: z.enum(["hint", "explain", "concept", "quick_method", "compare_options", "daily_coach"]),
    message: z.string().min(1).max(4000),
  })
  .strict();

export async function POST(req: Request) {
  const csrf = guardMutation(req);
  if (csrf) return csrf;
  const user = await requireUser();
  if (isResponse(user)) return user;
  try {
    const body = Body.parse(await req.json());
    const d = getDb();
    let threadId = body.threadId ?? null;
    if (!threadId) {
      threadId = newId("thr_");
      d.prepare("INSERT INTO tutor_threads(id, user_id, topic_id, created_at) VALUES (?,?,?,?)").run(threadId, user.id, body.topicId ?? null, new Date().toISOString());
    } else {
      const t = d.prepare("SELECT id FROM tutor_threads WHERE id=? AND user_id=?").get(threadId, user.id);
      if (!t) return NextResponse.json({ error: { code: "NOT_FOUND", message: "Thread tidak ditemukan" } }, { status: 404 });
    }
    d.prepare("INSERT INTO tutor_messages(id, thread_id, role, content, created_at) VALUES (?,?, 'user', ?, ?)").run(newId("msg_"), threadId, body.message, new Date().toISOString());
    const result = await askTutor(d, user.id, {
      mode: body.mode as TutorMode,
      message: body.message,
      topicId: body.topicId ?? null,
      questionId: body.questionId ?? null,
      selectedOptionId: body.selectedOptionId ?? null,
    });
    d.prepare("INSERT INTO tutor_messages(id, thread_id, role, content, evidence_refs_json, model, created_at) VALUES (?,?, 'assistant', ?, ?, ?, ?)").run(
      newId("msg_"), threadId, result.answer, JSON.stringify(result.citations), result.source === "ai" ? llmConfig().model : "local", new Date().toISOString(),
    );
    return NextResponse.json({ threadId, ...result });
  } catch (e) {
    return handleError(e);
  }
}

export async function GET() {
  const user = await requireUser();
  if (isResponse(user)) return user;
  const cfg = llmConfig();
  return NextResponse.json({
    enabled: cfg.enabled,
    model: cfg.enabled ? cfg.model : null,
    providerHost: cfg.baseUrl ? new URL(cfg.baseUrl).host : null,
    usage: usageToday(getDb(), user.id),
    limits: { dailyRequests: cfg.dailyRequestLimit, dailyTokens: cfg.dailyTokenLimit },
  });
}

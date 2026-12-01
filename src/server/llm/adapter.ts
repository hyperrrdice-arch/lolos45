import "server-only";

// Adapter LLM OpenAI-compatible (PRD §9.1). Satu-satunya jalur keluar ke provider.
// Tanpa konfigurasi / LLM_ENABLED=false, semua fungsi belajar inti tetap berjalan.
export interface LlmConfig {
  enabled: boolean;
  baseUrl: string;
  apiKey: string;
  model: string;
  timeoutMs: number;
  dailyRequestLimit: number;
  dailyTokenLimit: number;
  maxOutputTokens: number;
  inputUsdPerMillion: number | null;
  outputUsdPerMillion: number | null;
}

export function llmConfig(): LlmConfig {
  const num = (v: string | undefined, fallback: number) => {
    const n = v ? Number(v) : NaN;
    return Number.isFinite(n) ? n : fallback;
  };
  const price = (v: string | undefined) => {
    const n = v ? Number(v) : NaN;
    return Number.isFinite(n) ? n : null;
  };
  return {
    enabled: process.env.LLM_ENABLED === "true" && !!process.env.LLM_API_KEY && !!process.env.LLM_MODEL,
    baseUrl: (process.env.LLM_BASE_URL || "").replace(/\/$/, ""),
    apiKey: process.env.LLM_API_KEY || "",
    model: process.env.LLM_MODEL || "",
    timeoutMs: num(process.env.LLM_TIMEOUT_MS, 30000),
    dailyRequestLimit: num(process.env.LLM_DAILY_REQUEST_LIMIT, 40),
    dailyTokenLimit: num(process.env.LLM_DAILY_TOKEN_LIMIT, 100000),
    maxOutputTokens: num(process.env.LLM_MAX_OUTPUT_TOKENS, 800),
    inputUsdPerMillion: price(process.env.LLM_INPUT_USD_PER_MILLION),
    outputUsdPerMillion: price(process.env.LLM_OUTPUT_USD_PER_MILLION),
  };
}

export interface GenerateInput {
  messages: { role: "system" | "user"; content: string }[];
  temperature?: number;
  maxTokens?: number;
}

export interface GenerateOutput {
  text: string;
  usage: { inputTokens: number | null; outputTokens: number | null };
  finishReason: string | null;
  model: string;
}

export class LlmError extends Error {
  constructor(
    public kind: "disabled" | "auth" | "rate_limit" | "timeout" | "transport" | "bad_response",
    message: string,
  ) {
    super(message);
  }
}

export async function generate(input: GenerateInput, cfg: LlmConfig = llmConfig()): Promise<GenerateOutput> {
  if (!cfg.enabled) throw new LlmError("disabled", "Tutor AI tidak aktif. Pembahasan terverifikasi tetap tersedia.");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), cfg.timeoutMs);
  let res: Response;
  try {
    res = await fetch(`${cfg.baseUrl}/chat/completions`, {
      method: "POST",
      signal: controller.signal,
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${cfg.apiKey}` },
      body: JSON.stringify({
        model: cfg.model,
        messages: input.messages,
        temperature: input.temperature ?? 0.2,
        max_tokens: input.maxTokens ?? cfg.maxOutputTokens,
      }),
    });
  } catch (e) {
    clearTimeout(timer);
    if ((e as Error).name === "AbortError") throw new LlmError("timeout", "Provider AI melewati batas waktu.");
    throw new LlmError("transport", "Provider AI tidak dapat dihubungi.");
  }
  clearTimeout(timer);
  if (res.status === 401 || res.status === 403) throw new LlmError("auth", "Kredensial provider AI ditolak.");
  if (res.status === 429) throw new LlmError("rate_limit", "Provider AI membatasi permintaan. Coba lagi nanti.");
  if (!res.ok) throw new LlmError("transport", `Provider AI menjawab ${res.status}.`);
  const data = (await res.json().catch(() => null)) as {
    choices?: { message?: { content?: string }; finish_reason?: string }[];
    usage?: { prompt_tokens?: number; completion_tokens?: number };
    model?: string;
  } | null;
  const text = data?.choices?.[0]?.message?.content;
  if (!text) throw new LlmError("bad_response", "Jawaban provider AI kosong atau tidak dikenal.");
  return {
    text,
    usage: { inputTokens: data?.usage?.prompt_tokens ?? null, outputTokens: data?.usage?.completion_tokens ?? null },
    finishReason: data?.choices?.[0]?.finish_reason ?? null,
    model: data?.model ?? cfg.model,
  };
}

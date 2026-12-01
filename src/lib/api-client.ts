// Klien API kecil: semua panggilan lewat /api/v1, error mengikuti kontrak {error:{code,message}}.
export interface ApiErrorBody {
  error: { code: string; message: string; details?: unknown };
}

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: unknown,
  ) {
    super(message);
  }
}

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api/v1${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  const data = (await res.json().catch(() => null)) as T | ApiErrorBody | null;
  if (!res.ok) {
    const err = (data as ApiErrorBody | null)?.error;
    throw new ApiError(res.status, err?.code ?? "ERROR", err?.message ?? `Permintaan gagal (${res.status})`, err?.details);
  }
  return data as T;
}

export function requestId(): string {
  return `rq_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

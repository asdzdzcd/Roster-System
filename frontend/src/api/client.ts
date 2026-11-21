export class ApiError extends Error {
  status: number; body: unknown;
  constructor(message: string, status: number, body: unknown) { super(message); this.status = status; this.body = body; }
}

export async function api<T>(path: string, opts: { method?: string; body?: unknown; params?: Record<string, string | number | boolean> } = {}): Promise<T> {
  const qs = opts.params ? "?" + new URLSearchParams(Object.entries(opts.params).map(([k, v]) => [k, String(v)])).toString() : "";
  const res = await fetch(`/api${path}${qs}`, {
    method: opts.method ?? "GET",
    headers: opts.body !== undefined ? { "Content-Type": "application/json" } : undefined,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const d = data?.detail;
    const msg = typeof d === "string" ? d : d?.message ?? (Array.isArray(d) ? d.map((x: { msg: string }) => x.msg).join("; ") : `Request failed (${res.status})`);
    throw new ApiError(msg, res.status, d);
  }
  return data as T;
}

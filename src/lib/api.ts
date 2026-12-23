/** Proste wywołanie naszego API; błędy zamienia na Error z czytelnym komunikatem. */
export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public code?: string,
  ) {
    super(message);
  }
}

export async function api<T = unknown>(
  path: string,
  options: { method?: string; body?: unknown; /** Po tym czasie bez odpowiedzi – jak brak połączenia. */ timeoutMs?: number } = {},
): Promise<T> {
  let res: Response;
  const abort = options.timeoutMs ? new AbortController() : null;
  const timer = abort ? setTimeout(() => abort.abort(), options.timeoutMs) : undefined;
  try {
    res = await fetch(path, {
      method: options.method ?? (options.body ? "POST" : "GET"),
      headers: options.body ? { "content-type": "application/json" } : undefined,
      body: options.body ? JSON.stringify(options.body) : undefined,
      cache: "no-store",
      signal: abort?.signal,
    });
  } catch {
    throw new ApiError("Brak połączenia z internetem. Spróbuj ponownie.", 0);
  } finally {
    clearTimeout(timer);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.error ?? "Coś poszło nie tak.", res.status, data.code);
  return data as T;
}

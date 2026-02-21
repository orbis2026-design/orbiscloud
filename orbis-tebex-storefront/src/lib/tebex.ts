const BASE = "https://headless.tebex.io/api/accounts";

function reqInit(method: string, body?: unknown): RequestInit {
  return {
    method,
    headers: { "Content-Type": "application/json", Accept: "*/*" },
    body: body ? JSON.stringify(body) : undefined,
  };
}

export async function tebexGet<T>(token: string, path: string): Promise<T> {
  const res = await fetch(`${BASE}/${token}${path}`, { ...reqInit("GET"), cache: "no-store" });
  if (!res.ok) throw new Error(`Tebex GET ${path} failed: ${res.status}`);
  return res.json() as Promise<T>;
}

/** Cached variant for read-heavy endpoints (listings). */
export async function tebexGetCached<T>(token: string, path: string, revalidateSeconds = 90): Promise<T> {
  const res = await fetch(`${BASE}/${token}${path}`, {
    ...reqInit("GET"),
    // Next.js route handlers support fetch caching via next.revalidate
    next: { revalidate: revalidateSeconds },
  } as any);
  if (!res.ok) throw new Error(`Tebex GET ${path} failed: ${res.status}`);
  return res.json() as Promise<T>;
}

export async function tebexPost<T>(token: string, path: string, body: unknown): Promise<T> {
  const res = await fetch(`${BASE}/${token}${path}`, { ...reqInit("POST", body), cache: "no-store" });
  if (!res.ok) throw new Error(`Tebex POST ${path} failed: ${res.status}`);
  return res.json() as Promise<T>;
}

export async function tebexPut(token: string, path: string, body: unknown): Promise<void> {
  const res = await fetch(`${BASE}/${token}${path}`, { ...reqInit("PUT", body), cache: "no-store" });
  if (!res.ok) throw new Error(`Tebex PUT ${path} failed: ${res.status}`);
}

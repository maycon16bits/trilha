const apiUrl = process.env.TRILHA_API_URL ?? "http://localhost:3000";

export const sessionCookie = "trilha_access_token";

export async function apiRequest(path: string, options: RequestInit = {}) {
  const url = new URL(path, apiUrl);
  return fetch(url, {
    ...options,
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  }).catch(() => null);
}

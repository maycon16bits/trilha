const apiUrl = process.env.TRILHA_API_URL ?? "http://localhost:3000";

export const sessionCookie = "trilha_access_token";

// O papel e o prazo orientam a navegação. A autorização continua sendo feita pela API.
export function readSessionClaims(token: string) {
  try {
    const payload = token.split(".")[1];
    const claims: { sub?: unknown; role?: unknown; exp?: unknown } = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8"),
    );
    if (
      typeof claims.sub !== "string" || !claims.sub ||
      typeof claims.role !== "string" || typeof claims.exp !== "number" || !Number.isSafeInteger(claims.exp)
    ) {
      return null;
    }
    return { userId: claims.sub, role: claims.role, expiresAt: claims.exp * 1000 };
  } catch {
    return null;
  }
}

export async function apiRequest(path: string, options: RequestInit = {}) {
  const url = new URL(path, apiUrl);
  return fetch(url, {
    ...options,
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  }).catch(() => null);
}

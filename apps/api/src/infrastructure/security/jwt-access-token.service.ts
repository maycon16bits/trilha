import { Inject, Service, Token } from "typedi";
import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { UserRole } from "../../domain/identity/enums";

const ACCESS_TOKEN_LIFETIME_SECONDS = 15 * 60;
const MINIMUM_KEY_BYTES = 32;

function encode(value: object): string {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

const ACCESS_TOKEN_HEADER = encode({ alg: "HS256", typ: "JWT" });
const TOKEN_PATTERN = /^([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]{43})$/;

type AccessTokenIdentity = { sub: string; role: UserRole };

export const JWT_SIGNING_KEY = new Token<Buffer>("JWT_SIGNING_KEY");

@Service()
export class JwtAccessTokenService {
  private readonly key: Buffer;
  // Single API process. A restart invalidates every session, including revoked tokens.
  private readonly sessions = new Map<string, number>();

  constructor(@Inject(JWT_SIGNING_KEY) key: Buffer) {
    if (key.length < MINIMUM_KEY_BYTES) {
      throw new Error("A chave de assinatura JWT deve ter pelo menos 32 bytes");
    }
    this.key = Buffer.from(key);
  }

  sign({ sub, role }: AccessTokenIdentity): string {
    const iat = Math.floor(Date.now() / 1000);
    // Entries are ordered by issuance and have the same lifetime.
    for (const [id, expiration] of this.sessions) {
      if (expiration > iat) break;
      this.sessions.delete(id);
    }
    const jti = randomUUID();
    const exp = iat + ACCESS_TOKEN_LIFETIME_SECONDS;
    const payload = encode({ sub, role, jti, iat, exp });
    this.sessions.set(jti, exp);
    const signingInput = `${ACCESS_TOKEN_HEADER}.${payload}`;
    const signature = this.signature(signingInput).toString("base64url");

    return `${signingInput}.${signature}`;
  }

  revoke(token: string): void {
    const claims = this.readSession(token);
    if (claims) this.sessions.delete(claims.jti);
  }

  verify(token: string): AccessTokenIdentity | null {
    const claims = this.readSession(token);
    return claims && { sub: claims.sub, role: claims.role };
  }

  private readSession(token: string) {
    const match = TOKEN_PATTERN.exec(token);
    const header = match?.[1];
    const payload = match?.[2];
    const signature = match?.[3];
    if (header !== ACCESS_TOKEN_HEADER || !payload || !signature) return null;

    const expected = this.signature(`${header}.${payload}`).toString("base64url");
    if (!timingSafeEqual(Buffer.from(expected), Buffer.from(signature))) return null;

    try {
      const claims = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as {
        jti?: unknown;
        sub?: unknown;
        role?: UserRole;
        iat?: unknown;
        exp?: unknown;
      } | null;
      const now = Math.floor(Date.now() / 1000);
      if (
        !claims ||
        typeof claims.sub !== "string" ||
        !claims.sub.trim() ||
        !claims.role ||
        !Object.values(UserRole).includes(claims.role) ||
        typeof claims.iat !== "number" ||
        !Number.isSafeInteger(claims.iat) ||
        claims.iat > now ||
        typeof claims.exp !== "number" ||
        !Number.isSafeInteger(claims.exp) ||
        claims.exp <= now ||
        typeof claims.jti !== "string" ||
        this.sessions.get(claims.jti) !== claims.exp
      ) {
        return null;
      }

      return { sub: claims.sub, role: claims.role, jti: claims.jti };
    } catch {
      return null;
    }
  }

  private signature(signingInput: string): Buffer {
    return createHmac("sha256", this.key).update(signingInput).digest();
  }
}

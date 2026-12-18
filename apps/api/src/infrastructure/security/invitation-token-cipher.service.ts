import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import type { InvitationTokenCipher } from "../../application/identity/Student/invitation-token-cipher";

const KEY_ID = /^[a-zA-Z0-9_-]{1,64}$/;
const KEY = /^[0-9a-f]{64}$/i;

export class InvitationTokenCipherService implements InvitationTokenCipher {
  constructor(
    private readonly activeKey: string,
    private readonly keys: ReadonlyMap<string, Buffer>,
  ) {
    if (
      !KEY_ID.test(activeKey) ||
      !keys.has(activeKey) ||
      [...keys].some(([id, key]) => !KEY_ID.test(id) || key.length !== 32)
    ) {
      throw new Error("Configuração de chaves de convite inválida");
    }
  }

  static fromEnv(source: NodeJS.ProcessEnv): InvitationTokenCipherService {
    try {
      const raw: unknown = JSON.parse(source.INVITATION_TOKEN_KEYS ?? "");
      if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error();
      const keys = new Map<string, Buffer>();
      for (const [id, hex] of Object.entries(raw)) {
        if (
          typeof hex !== "string" ||
          !KEY.test(hex) ||
          /^(.)\1+$/i.test(hex) ||
          hex.toLowerCase() === source.JWT_SECRET?.toLowerCase()
        )
          throw new Error();
        keys.set(id, Buffer.from(hex, "hex"));
      }
      return new InvitationTokenCipherService(source.INVITATION_TOKEN_KEY_ID ?? "", keys);
    } catch {
      throw new Error(
        "Configure INVITATION_TOKEN_KEY_ID e INVITATION_TOKEN_KEYS com chaves de 32 bytes independentes do JWT",
      );
    }
  }

  encrypt(token: string, invitationId: string): string {
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", this.keys.get(this.activeKey)!, iv);
    cipher.setAAD(Buffer.from(`invitation:v1:${invitationId}:${this.activeKey}`));
    const ciphertext = Buffer.concat([cipher.update(token, "utf8"), cipher.final()]);
    return [
      "v1",
      this.activeKey,
      iv.toString("base64url"),
      ciphertext.toString("base64url"),
      cipher.getAuthTag().toString("base64url"),
    ].join(".");
  }

  decrypt(envelope: string, invitationId: string): string | null {
    const [version, keyId, iv, ciphertext, tag, extra] = envelope.split(".");
    const key = keyId ? this.keys.get(keyId) : undefined;
    if (version !== "v1" || !key || !iv || !ciphertext || !tag || extra !== undefined) return null;
    try {
      const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(iv, "base64url"), { authTagLength: 16 });
      decipher.setAAD(Buffer.from(`invitation:v1:${invitationId}:${keyId}`));
      decipher.setAuthTag(Buffer.from(tag, "base64url"));
      return Buffer.concat([decipher.update(Buffer.from(ciphertext, "base64url")), decipher.final()]).toString("utf8");
    } catch {
      return null;
    }
  }
}

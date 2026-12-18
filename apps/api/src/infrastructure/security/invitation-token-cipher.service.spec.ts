import { randomBytes } from "node:crypto";
import { InvitationTokenCipherService } from "./invitation-token-cipher.service";

describe("InvitationTokenCipherService", () => {
  const key = randomBytes(32);
  const other = randomBytes(32);
  const cipher = new InvitationTokenCipherService("old", new Map([["old", key]]));
  it("encrypts with random IVs and authenticates the invitation identity and ciphertext", () => {
    const envelope = cipher.encrypt("secret", "id");
    expect(envelope).not.toContain("secret");
    expect(cipher.encrypt("secret", "id")).not.toBe(envelope);
    expect(cipher.decrypt(envelope, "id")).toBe("secret");
    expect(cipher.decrypt(envelope, "other-id")).toBeNull();
    const parts = envelope.split(".");
    parts[3] = Buffer.from("tampered").toString("base64url");
    expect(cipher.decrypt(parts.join("."), "id")).toBeNull();
  });
  it("reads old envelopes after rotation and fails closed if their key is removed", () => {
    const envelope = cipher.encrypt("secret", "id");
    const rotated = new InvitationTokenCipherService(
      "new",
      new Map([
        ["old", key],
        ["new", other],
      ]),
    );
    expect(rotated.decrypt(envelope, "id")).toBe("secret");
    expect(rotated.encrypt("secret", "id")).toMatch(/^v1\.new\./);
    expect(new InvitationTokenCipherService("new", new Map([["new", other]])).decrypt(envelope, "id")).toBeNull();
  });
  it("validates environment without exposing keys", () => {
    expect(() => InvitationTokenCipherService.fromEnv({})).toThrow("Configure INVITATION_TOKEN_KEY_ID");
    expect(() =>
      InvitationTokenCipherService.fromEnv({
        INVITATION_TOKEN_KEY_ID: "old",
        INVITATION_TOKEN_KEYS: JSON.stringify({ old: key.toString("hex") }),
        JWT_SECRET: key.toString("hex"),
      }),
    ).toThrow();
    expect(
      InvitationTokenCipherService.fromEnv({
        INVITATION_TOKEN_KEY_ID: "old",
        INVITATION_TOKEN_KEYS: JSON.stringify({ old: key.toString("hex") }),
      }).decrypt(cipher.encrypt("secret", "id"), "id"),
    ).toBe("secret");
  });
});

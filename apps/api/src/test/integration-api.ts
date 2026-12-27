import { randomBytes } from "node:crypto";
import { createPrismaApp } from "../create-prisma-app";
import { createPrismaClient } from "../infrastructure/database/prisma";
import { CryptoService } from "../infrastructure/security/crypto.service";
import { InvitationTokenCipherService } from "../infrastructure/security/invitation-token-cipher.service";
import { JwtAccessTokenService } from "../infrastructure/security/jwt-access-token.service";

declare const integration: {
  clearRows(): Promise<void>;
  setApp(app: ReturnType<typeof createPrismaApp>): void;
};

if (!process.env.TEST_DATABASE_URL) throw new Error("O banco de integração não foi configurado.");

export const prisma = createPrismaClient(process.env.TEST_DATABASE_URL);
export const key = randomBytes(32);
export const cipher = new InvitationTokenCipherService("test", new Map([["test", randomBytes(32)]]));
export const crypto = new CryptoService();
export let tokens = new JwtAccessTokenService(key);

export function reloadApp() {
  integration.setApp(createPrismaApp(prisma, tokens, cipher, crypto));
}

beforeAll(reloadApp);

let firstTest = true;
beforeEach(async () => {
  await integration.clearRows();
  // O primeiro teste usa a aplicação montada em beforeAll. Os demais recebem sessões e limites novos.
  if (!firstTest) {
    tokens = new JwtAccessTokenService(key);
    reloadApp();
  }
  firstTest = false;
});

afterAll(async () => {
  await prisma.$disconnect();
});

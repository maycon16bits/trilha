import "reflect-metadata";
import { createPrismaApp } from "./create-prisma-app";
import { loadEnv } from "./infrastructure/config/env";
import { createPrismaClient } from "./infrastructure/database/prisma";
import { InvitationTokenCipherService } from "./infrastructure/security/invitation-token-cipher.service";
import { JwtAccessTokenService } from "./infrastructure/security/jwt-access-token.service";

const env = loadEnv();
const invitationCipher = InvitationTokenCipherService.fromEnv(process.env);
const prisma = createPrismaClient(env.DATABASE_URL);
const accessTokens = new JwtAccessTokenService(Buffer.from(env.JWT_SECRET, "hex"));
const app = createPrismaApp(prisma, accessTokens, invitationCipher);

app.listen(env.PORT, () => {
  console.log(`Server running at http://localhost:${env.PORT}`);
});

import { randomBytes, randomUUID } from "node:crypto";
import request from "supertest";
import { createPrismaApp } from "../create-prisma-app";
import { UserRole, UserStatus } from "../domain/identity/enums";
import { createPrismaClient } from "../infrastructure/database/prisma";
import { InvitationTokenCipherService } from "../infrastructure/security/invitation-token-cipher.service";
import { JwtAccessTokenService } from "../infrastructure/security/jwt-access-token.service";

export function createSubjectsTestApp() {
  if (!process.env.TEST_DATABASE_URL) throw new Error("TEST_DATABASE_URL não foi configurada");
  const prisma = createPrismaClient(process.env.TEST_DATABASE_URL);
  const tokens = new JwtAccessTokenService(randomBytes(32));
  const cipher = new InvitationTokenCipherService("test", new Map([["test", randomBytes(32)]]));
  const app = createPrismaApp(prisma, tokens, cipher);
  let jwt: string;

  async function actor(role: UserRole, status = UserStatus.ACTIVE) {
    const user = await prisma.user.create({
      data: {
        name: "Test User",
        email: randomUUID() + "@example.com",
        phone: "81999999999",
        passwordHash: "unused",
        role,
        status,
      },
    });
    return tokens.sign({ sub: user.id, role });
  }

  beforeEach(async () => {
    jwt = await actor(UserRole.COORDINATOR);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  return {
    app,
    prisma,
    actor,
    seed: (name = "Matemática", allowsEssay = false) => prisma.subject.create({ data: { name, allowsEssay } }),
    post: () => request(app).post("/subjects").auth(jwt, { type: "bearer" }),
    get: () => request(app).get("/subjects").auth(jwt, { type: "bearer" }),
    patch: (id: string) => request(app).patch("/subjects/" + id).auth(jwt, { type: "bearer" }),
    delete: (id: string) => request(app).delete("/subjects/" + id).auth(jwt, { type: "bearer" }),
  };
}

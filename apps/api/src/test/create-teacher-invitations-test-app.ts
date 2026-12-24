import { randomBytes, randomUUID } from "node:crypto";
import request from "supertest";
import { createPrismaApp } from "../create-prisma-app";
import { UserRole, UserStatus } from "../domain/identity/enums";
import { createPrismaClient } from "../infrastructure/database/prisma";
import { CryptoService } from "../infrastructure/security/crypto.service";
import { InvitationTokenCipherService } from "../infrastructure/security/invitation-token-cipher.service";
import { JwtAccessTokenService } from "../infrastructure/security/jwt-access-token.service";

export const teacherRoute = "/teacher-invitations";
export const contacts = { email: "teacher@example.com", phone: "81988888888" };

export function createTeacherInvitationsTestApp() {
  if (!process.env.TEST_DATABASE_URL) throw new Error("TEST_DATABASE_URL não foi configurada");
  const prisma = createPrismaClient(process.env.TEST_DATABASE_URL);
  const tokens = new JwtAccessTokenService(randomBytes(32));
  const cipher = new InvitationTokenCipherService("test", new Map([["test", randomBytes(32)]]));
  const crypto = new CryptoService();
  let app: ReturnType<typeof createPrismaApp>;
  let coordinator: Awaited<ReturnType<typeof actor>>;

  async function actor(role = UserRole.COORDINATOR, status = UserStatus.ACTIVE, withProfile = true) {
    const user = await prisma.user.create({
      data: {
        name: "Test User",
        email: `${randomUUID()}@example.com`,
        phone: "81999999999",
        passwordHash: "unused",
        role,
        status,
        ...(withProfile && role !== UserRole.STUDENT && { staffProfile: { create: {} } }),
      },
    });
    return { id: user.id, email: user.email, jwt: tokens.sign({ sub: user.id, role }) };
  }

  beforeEach(async () => {
    app = createPrismaApp(prisma, tokens, cipher, crypto);
    coordinator = await actor();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  function get(path: string) {
    return request(app).get(path).auth(coordinator.jwt, { type: "bearer" });
  }

  function post(path: string) {
    return request(app).post(path).auth(coordinator.jwt, { type: "bearer" });
  }

  function lookup(token: string) {
    return request(app)
      .post(teacherRoute + "/contacts")
      .send({ token });
  }

  async function issue(email = contacts.email, route = teacherRoute) {
    const { body } = await post(route)
      .send({ ...contacts, email })
      .expect(201);
    const { invitationId: id, token, expiresAt } = body as { invitationId: string; token: string; expiresAt: string };
    return { id, token, expiresAt, path: route + "/" + id };
  }

  async function seed(state: "legacy" | "expired" | "used" | "revoked") {
    const invitation = await issue();
    const where = { id: invitation.id };
    if (state === "revoked") {
      await post(invitation.path + "/revoke").expect(200);
    } else if (state === "expired") {
      const now = Date.now();
      await prisma.invitation.update({
        where,
        data: { createdAt: new Date(now - 120_000), expiresAt: new Date(now - 60_000) },
      });
    } else if (state === "used") {
      const user = await prisma.user.create({
        data: {
          ...contacts,
          name: "Test Teacher",
          passwordHash: "unused",
          role: UserRole.TEACHER,
          staffProfile: { create: {} },
        },
      });
      await prisma.invitation.update({
        where,
        data: { usedAt: new Date(), encryptedToken: null, userId: user.id },
      });
    } else {
      await prisma.invitation.update({ where, data: { encryptedToken: null } });
    }
    return invitation;
  }

  return {
    prisma,
    tokens,
    crypto,
    cipher,
    actor,
    get,
    post,
    lookup,
    issue,
    seed,
    get app() {
      return app;
    },
    get coordinator() {
      return coordinator;
    },
  };
}

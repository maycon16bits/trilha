import { randomBytes } from "node:crypto";
import request from "supertest";
import { createApp } from "../../../app";
import {
  CRYPTO_SERVICE,
  INVITATION_REPOSITORY,
  INVITATION_TOKEN_CIPHER,
  INVITATION_VALIDITY,
  SEVEN_DAYS_IN_MS,
  STAFF_PROFILE_REPOSITORY,
  STUDENT_REGISTRATION_REPOSITORY,
  USER_REPOSITORY,
} from "../../../application/tokens";
import { UserRole } from "../../../domain/identity/enums";
import { createPrismaClient } from "../../../infrastructure/database/prisma";
import { PrismaInvitationRepository } from "../../../infrastructure/database/repositories/prisma-invitation.repository";
import { PrismaStaffProfileRepository } from "../../../infrastructure/database/repositories/prisma-staff-profile.repository";
import { PrismaStudentRegistrationRepository } from "../../../infrastructure/database/repositories/prisma-student-registration.repository";
import { PrismaUserRepository } from "../../../infrastructure/database/repositories/prisma-user.repository";
import { CryptoService } from "../../../infrastructure/security/crypto.service";
import { InvitationTokenCipherService } from "../../../infrastructure/security/invitation-token-cipher.service";
import { JwtAccessTokenService } from "../../../infrastructure/security/jwt-access-token.service";
import { InvitationsController } from "./invitations.controller";

describe("POST /invitations/contacts (Prisma)", () => {
  const route = "/invitations/contacts";
  const contacts = { email: "aluno@example.com", phone: "81988888888" };
  const invalid = { error: { code: "INVALID_INVITATION", message: "Convite inválido" } };
  const tokens = new JwtAccessTokenService(randomBytes(32));
  const cipher = new InvitationTokenCipherService("test", new Map([["test", randomBytes(32)]]));
  let prisma: ReturnType<typeof createPrismaClient>;
  let app: ReturnType<typeof createApp>;

  beforeAll(() => {
    if (!process.env.TEST_DATABASE_URL) throw new Error("TEST_DATABASE_URL não foi configurada");
    prisma = createPrismaClient(process.env.TEST_DATABASE_URL);
  });

  beforeEach(() => {
    app = createApp({
      prisma,
      accessTokenVerifier: tokens,
      controllers: [InvitationsController],
      services: [
        { id: USER_REPOSITORY, type: PrismaUserRepository },
        { id: INVITATION_REPOSITORY, type: PrismaInvitationRepository },
        { id: STAFF_PROFILE_REPOSITORY, type: PrismaStaffProfileRepository },
        { id: STUDENT_REGISTRATION_REPOSITORY, type: PrismaStudentRegistrationRepository },
        { id: CRYPTO_SERVICE, type: CryptoService },
        { id: INVITATION_TOKEN_CIPHER, value: cipher },
        { id: INVITATION_VALIDITY, value: SEVEN_DAYS_IN_MS },
      ],
    });
  });

  afterAll(async () => {
    await prisma?.$disconnect();
  });

  async function createInvitation() {
    const coordinator = await prisma.user.create({
      data: {
        name: "Coordenação",
        email: "coord@example.com",
        phone: "81999999999",
        role: UserRole.COORDINATOR,
        passwordHash: "unused",
        staffProfile: { create: {} },
      },
    });
    const jwt = tokens.sign({ sub: coordinator.id, role: UserRole.COORDINATOR });
    const { body } = await request(app).post("/invitations").auth(jwt, { type: "bearer" }).send(contacts).expect(201);
    return { id: body.invitationId as string, token: body.token as string };
  }

  function lookup(token: string) {
    return request(app).post(route).send({ token });
  }

  function accept(token: string) {
    return request(app)
      .post("/invitations/accept")
      .send({
        token,
        name: "Maria Silva",
        password: "senha1234",
        birthDate: "2005-01-01",
        educationLevel: "HIGH_SCHOOL_3",
        schoolName: "Escola Estadual",
        schoolSituation: "STUDYING",
        schoolType: "PUBLIC",
        emergencyContact: { name: "Joana Silva", relationship: "mãe", phone: "81988887777", isGuardian: true },
      });
  }

  it("preserves the invitation across two lookups and hides contacts after acceptance", async () => {
    const { id, token } = await createInvitation();
    const before = await prisma.invitation.findUniqueOrThrow({ where: { id } });
    await lookup(token).expect(200, contacts).expect("Cache-Control", "no-store");
    await lookup(token).expect(200, contacts);
    expect(await prisma.invitation.findUniqueOrThrow({ where: { id } })).toEqual(before);
    expect(await prisma.user.count({ where: { email: contacts.email } })).toBe(0);

    const { body } = await accept(token).expect(201);
    expect(await prisma.invitation.findUniqueOrThrow({ where: { id } })).toMatchObject({
      usedAt: expect.any(Date),
      userId: body.userId,
    });
    await lookup(token).expect(400, invalid);
  });

  it("does not disclose an open invitation for an unknown token", async () => {
    const { token } = await createInvitation();
    await lookup(token + "x").expect(400, invalid);
  });

  it.each([
    ["revoked", () => ({ revokedAt: new Date(), encryptedToken: null })],
    ["expired", () => ({ createdAt: new Date(Date.now() - 120_000), expiresAt: new Date(Date.now() - 60_000) })],
    ["teacher", () => ({ role: UserRole.TEACHER })],
  ] as const)("does not reveal or change a %s invitation", async (_state, changes) => {
    const { id, token } = await createInvitation();
    const before = await prisma.invitation.update({ where: { id }, data: changes() });
    await lookup(token).expect(400, invalid);
    expect(await prisma.invitation.findUniqueOrThrow({ where: { id } })).toEqual(before);
  });

  it.each([{}, { token: "" }, { token: "   " }, { token: 123 }, { token: null }])(
    "rejects invalid input %j",
    async (body) => {
      const response = await request(app).post(route).send(body).expect(400);
      expect(response.body.error.code).toBe("VALIDATION_ERROR");
    },
  );

  it("rejects extra fields without echoing their values or the valid token", async () => {
    const { token } = await createInvitation();
    const response = await request(app)
      .post(route)
      .send({ token, ...contacts })
      .expect(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
    for (const value of [token, contacts.email, contacts.phone]) expect(response.text).not.toContain(value);
  });

  it("limits lookups to 20 per IP per minute without blocking acceptance", async () => {
    const { token } = await createInvitation();
    for (let i = 0; i < 20; i++) await lookup(token).expect(200, contacts);
    const response = await lookup(token).expect(429).expect("Retry-After", /\d+/);
    expect(response.body.error.code).toBe("RATE_LIMITED");
    await accept(token).expect(201);
  });
});

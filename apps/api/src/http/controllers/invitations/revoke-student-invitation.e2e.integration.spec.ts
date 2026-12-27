import { randomBytes, randomUUID } from "node:crypto";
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
import { Invitation, User } from "../../../domain/identity/entities";
import { UserRole } from "../../../domain/identity/enums";
import { Email, Phone } from "../../../domain/identity/value-objects";
import { UniqueEntityId } from "../../../domain/shared/unique-entity-id";
import { createPrismaClient } from "../../../infrastructure/database/prisma";
import { PrismaInvitationRepository } from "../../../infrastructure/database/repositories/prisma-invitation.repository";
import { PrismaStaffProfileRepository } from "../../../infrastructure/database/repositories/prisma-staff-profile.repository";
import { PrismaStudentRegistrationRepository } from "../../../infrastructure/database/repositories/prisma-student-registration.repository";
import { PrismaUserRepository } from "../../../infrastructure/database/repositories/prisma-user.repository";
import { CryptoService } from "../../../infrastructure/security/crypto.service";
import { InvitationTokenCipherService } from "../../../infrastructure/security/invitation-token-cipher.service";
import { JwtAccessTokenService } from "../../../infrastructure/security/jwt-access-token.service";
import { InvitationsController } from "./invitations.controller";

describe("POST /invitations/:invitationId/revoke (Prisma)", () => {
  const crypto = new CryptoService();
  const cipher = new InvitationTokenCipherService("test", new Map([["test", randomBytes(32)]]));
  const tokens = new JwtAccessTokenService(randomBytes(32));
  const email = "aluno@example.com";
  const phone = "81988888888";
  const form = {
    name: "Maria Silva",
    password: "senha1234",
    birthDate: "2005-01-01",
    educationLevel: "HIGH_SCHOOL_3",
    schoolName: "Escola Estadual",
    schoolSituation: "STUDYING",
    schoolType: "PUBLIC",
    emergencyContact: { name: "Joana Silva", relationship: "mãe", phone: "81988887777", isGuardian: true },
  };
  let prisma: ReturnType<typeof createPrismaClient>;
  let users: PrismaUserRepository;
  let invitations: PrismaInvitationRepository;
  let app: ReturnType<typeof createApp>;
  let coordinator: { user: User; jwt: string };

  beforeAll(() => {
    if (!process.env.TEST_DATABASE_URL) throw new Error("TEST_DATABASE_URL não foi configurada");
    prisma = createPrismaClient(process.env.TEST_DATABASE_URL);
    users = new PrismaUserRepository(prisma);
    invitations = new PrismaInvitationRepository(prisma);
    app = createApp({
      prisma,
      accessTokenVerifier: tokens,
      controllers: [InvitationsController],
      services: [
        { id: USER_REPOSITORY, value: users },
        { id: INVITATION_REPOSITORY, value: invitations },
        { id: STAFF_PROFILE_REPOSITORY, value: new PrismaStaffProfileRepository(prisma) },
        { id: STUDENT_REGISTRATION_REPOSITORY, value: new PrismaStudentRegistrationRepository(prisma) },
        { id: CRYPTO_SERVICE, value: crypto },
        { id: INVITATION_TOKEN_CIPHER, value: cipher },
        { id: INVITATION_VALIDITY, value: SEVEN_DAYS_IN_MS },
      ],
    });
  });
  beforeEach(async () => {
    coordinator = await actor();
  });
  afterAll(async () => {
    await prisma?.$disconnect();
  });

  async function actor(role = UserRole.COORDINATOR, inactive = false) {
    const user = User.create(
      { name: "Usuário de teste", email: `${randomUUID()}@example.com`, phone, role, passwordHash: "unused" },
      new Date(),
    );
    if (inactive) user.deactivate(new Date());
    await users.add(user);
    if (role === UserRole.COORDINATOR) await prisma.staffProfile.create({ data: { userId: user.id.toString() } });
    return { user, jwt: tokens.sign({ sub: user.id.toString(), role }) };
  }

  function create(contacts = { email, phone }) {
    return request(app).post("/invitations").auth(coordinator.jwt, { type: "bearer" }).send(contacts);
  }
  function revoke(invitationId: string, jwt = coordinator.jwt) {
    return request(app).post(`/invitations/${invitationId}/revoke`).auth(jwt, { type: "bearer" });
  }
  function view(invitationId: string) {
    return request(app).get(`/invitations/${invitationId}`).auth(coordinator.jwt, { type: "bearer" });
  }
  function accept(token: string) {
    return request(app)
      .post("/invitations/accept")
      .send({ ...form, token });
  }

  async function seed(options: { legacy?: boolean; expired?: boolean; role?: UserRole } = {}) {
    const now = new Date();
    const id = new UniqueEntityId();
    const token = crypto.generateToken();
    const invitation = Invitation.create(
      {
        role: options.role ?? UserRole.STUDENT,
        email: Email.create(email),
        phone: Phone.create(phone),
        invitedBy: coordinator.user.id,
        tokenHash: crypto.hashToken(token),
        encryptedToken: options.legacy ? null : cipher.encrypt(token, id.toString()),
        expiresAt: new Date(now.getTime() + (options.expired ? -1000 : 60_000)),
      },
      new Date(now.getTime() - 2000),
      id,
    );
    await invitations.add(invitation);
    return { invitationId: id.toString(), token };
  }

  it("revokes without creating a replacement and permits a new invitation for the corrected phone", async () => {
    const { body: original } = await create().expect(201);
    const old = await prisma.invitation.findUniqueOrThrow({ where: { id: original.invitationId } });
    expect(old.encryptedToken).not.toBeNull();
    await create({ email, phone: "81977776666" }).expect(409);

    const response = await revoke(original.invitationId).expect(200).expect("Cache-Control", "no-store");
    expect(response.body).toEqual({
      invitationId: original.invitationId,
      status: "REVOKED",
      revokedAt: expect.any(String),
    });
    expect(await prisma.invitation.count()).toBe(1);
    expect(await prisma.invitation.findUniqueOrThrow({ where: { id: original.invitationId } })).toEqual({
      ...old,
      encryptedToken: null,
      revokedAt: new Date(response.body.revokedAt),
    });
    expect((await view(original.invitationId).expect(200)).body).toMatchObject({
      status: "REVOKED",
      token: null,
      linkStatus: "CLOSED",
      email,
      phone,
    });
    expect((await accept(original.token).expect(410)).body.error.code).toBe("INVITATION_REVOKED");
    expect(await prisma.user.count({ where: { email } })).toBe(0);

    const correctedPhone = "81977776666";
    const { body: replacement } = await create({ email, phone: correctedPhone }).expect(201);
    expect(replacement.invitationId).not.toBe(original.invitationId);
    expect(replacement.token).not.toBe(original.token);
    expect(await prisma.invitation.count({ where: { email, revokedAt: null, usedAt: null } })).toBe(1);
    expect((await accept(original.token).expect(410)).body.error.code).toBe("INVITATION_REVOKED");
    const { body: account } = await accept(replacement.token).expect(201);
    expect(await prisma.user.findUniqueOrThrow({ where: { id: account.userId } })).toMatchObject({
      email,
      phone: correctedPhone,
      role: UserRole.STUDENT,
    });
  });

  it("allows another active coordinator to revoke a legacy invitation and create one with a corrected email", async () => {
    const { invitationId, token } = await seed({ legacy: true });
    const other = await actor();
    await revoke(invitationId, other.jwt).expect(200);
    expect((await view(invitationId).expect(200)).body).toMatchObject({ status: "REVOKED", token: null });
    await accept(token).expect(410);
    await create({ email: "corrigido@example.com", phone }).expect(201);
    expect(await prisma.invitation.count()).toBe(2);
  });

  it("rejects repeated cancellations without changing the original revocation date", async () => {
    const { body } = await create().expect(201);
    const first = await revoke(body.invitationId).expect(200);
    expect((await revoke(body.invitationId).expect(410)).body.error.code).toBe("INVITATION_REVOKED");
    expect((await prisma.invitation.findUniqueOrThrow({ where: { id: body.invitationId } })).revokedAt).toEqual(
      new Date(first.body.revokedAt),
    );
    expect(await prisma.invitation.count()).toBe(1);
  });

  it("rejects cancellation after an invitation is used without affecting the student account", async () => {
    const { body } = await create().expect(201);
    const { body: accepted } = await accept(body.token).expect(201);
    const before = await prisma.invitation.findUniqueOrThrow({ where: { id: body.invitationId } });
    expect((await revoke(body.invitationId).expect(409)).body.error.code).toBe("INVITATION_ALREADY_USED");
    expect(await prisma.invitation.findUniqueOrThrow({ where: { id: body.invitationId } })).toEqual(before);
    expect(await prisma.student.findUnique({ where: { userId: accepted.userId } })).not.toBeNull();
  });

  it("rejects expired invitations and leaves their state unchanged", async () => {
    const { invitationId } = await seed({ expired: true });
    const before = await prisma.invitation.findUniqueOrThrow({ where: { id: invitationId } });
    expect((await revoke(invitationId).expect(410)).body.error.code).toBe("INVITATION_EXPIRED");
    expect(await prisma.invitation.findUniqueOrThrow({ where: { id: invitationId } })).toEqual(before);
    expect((await view(invitationId).expect(200)).body).toMatchObject({ status: "EXPIRED", token: null });
  });

  it("rejects malformed, missing and non-student invitations", async () => {
    const teacher = await seed({ role: UserRole.TEACHER });
    const before = await prisma.invitation.findUniqueOrThrow({ where: { id: teacher.invitationId } });
    await revoke("invalid-id").expect(400);
    await revoke(randomUUID()).expect(404);
    await revoke(teacher.invitationId).expect(404);
    expect(await prisma.invitation.findUniqueOrThrow({ where: { id: teacher.invitationId } })).toEqual(before);
  });

  it("requires an active coordinator from the JWT and does not change the invitation on access errors", async () => {
    const { body } = await create().expect(201);
    const id = body.invitationId;
    const before = await prisma.invitation.findUniqueOrThrow({ where: { id } });
    await request(app).post(`/invitations/${id}/revoke`).expect(401);
    await revoke(id, "invalid-token").expect(401);
    await revoke(id, (await actor(UserRole.STUDENT)).jwt).expect(403);
    const teacher = await actor(UserRole.TEACHER);
    await revoke(id, teacher.jwt).expect(403);
    await revoke(id, tokens.sign({ sub: teacher.user.id.toString(), role: UserRole.COORDINATOR })).expect(401);
    await revoke(id, (await actor(UserRole.COORDINATOR, true)).jwt).expect(401);
    await revoke(id, tokens.sign({ sub: randomUUID(), role: UserRole.COORDINATOR })).expect(401);
    const revokedSession = (await actor()).jwt;
    tokens.revoke(revokedSession);
    await revoke(id, revokedSession).expect(401);
    expect(await prisma.invitation.findUniqueOrThrow({ where: { id } })).toEqual(before);
  });

  it("persists only one concurrent cancellation", async () => {
    const { body } = await create().expect(201);
    const results = await Promise.all([revoke(body.invitationId), revoke(body.invitationId)]);
    expect(results.filter((result) => result.status === 200)).toHaveLength(1);
    expect([409, 410]).toContain(results.find((result) => result.status !== 200)?.status);
    expect(await prisma.invitation.count()).toBe(1);
    expect(await prisma.invitation.findUniqueOrThrow({ where: { id: body.invitationId } })).toMatchObject({
      revokedAt: expect.any(Date),
      encryptedToken: null,
      usedAt: null,
    });
  });

  it("does not allow both acceptance and revocation to succeed", async () => {
    const { body } = await create().expect(201);
    const [revocation, acceptance] = await Promise.all([revoke(body.invitationId), accept(body.token)]);
    const row = await prisma.invitation.findUniqueOrThrow({ where: { id: body.invitationId } });
    expect(row.encryptedToken).toBeNull();
    if (revocation.status === 200) {
      expect([409, 410]).toContain(acceptance.status);
      expect(row).toMatchObject({ revokedAt: expect.any(Date), usedAt: null, userId: null });
      expect(await prisma.user.count({ where: { email } })).toBe(0);
      expect(await prisma.student.count()).toBe(0);
    } else {
      expect(acceptance.status).toBe(201);
      expect(revocation.status).toBe(409);
      expect(row).toMatchObject({ revokedAt: null, usedAt: expect.any(Date), userId: acceptance.body.userId });
      expect(await prisma.user.count({ where: { email } })).toBe(1);
      expect(await prisma.student.count()).toBe(1);
    }
  });

  it("does not allow both reissue and cancellation of a legacy invitation to succeed", async () => {
    const { invitationId } = await seed({ legacy: true });
    const [revocation, reissue] = await Promise.all([
      revoke(invitationId),
      request(app).post(`/invitations/${invitationId}/reissue`).auth(coordinator.jwt, { type: "bearer" }),
    ]);
    if (revocation.status === 200) {
      expect([409, 410]).toContain(reissue.status);
      expect(await prisma.invitation.count()).toBe(1);
    } else {
      expect(reissue.status).toBe(201);
      expect([409, 410]).toContain(revocation.status);
      expect(await prisma.invitation.count()).toBe(2);
    }
    expect(await prisma.invitation.findUniqueOrThrow({ where: { id: invitationId } })).toMatchObject({
      revokedAt: expect.any(Date),
      encryptedToken: null,
      usedAt: null,
    });
  });
});

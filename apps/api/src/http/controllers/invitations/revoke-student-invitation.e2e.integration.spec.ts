import { randomUUID } from "node:crypto";
import { Invitation, User } from "../../../domain/identity/entities";
import { UserRole } from "../../../domain/identity/enums";
import { Email, Phone } from "../../../domain/identity/value-objects";
import { UniqueEntityId } from "../../../domain/shared/unique-entity-id";
import { PrismaInvitationRepository } from "../../../infrastructure/database/repositories/prisma-invitation.repository";
import { PrismaUserRepository } from "../../../infrastructure/database/repositories/prisma-user.repository";
import {
  bearerHeaders,
  expectResponse,
  makeRequest,
  type ApiError,
  type IssuedInvitation,
} from "../../../test/make-request";
import { cipher, crypto, prisma, tokens } from "../../../test/integration-api";

describe("POST /invitations/:invitationId/revoke (Prisma)", () => {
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
  const users = new PrismaUserRepository(prisma);
  const invitations = new PrismaInvitationRepository(prisma);
  let coordinator: { user: User; jwt: string };

  beforeEach(async () => {
    coordinator = await actor();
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
    return { method: "post", path: "/invitations", headers: bearerHeaders(coordinator.jwt), body: contacts } as const;
  }
  function revoke(invitationId: string, jwt = coordinator.jwt) {
    return { method: "post", path: `/invitations/${invitationId}/revoke`, headers: bearerHeaders(jwt) } as const;
  }
  function view(invitationId: string) {
    return { method: "get", path: `/invitations/${invitationId}`, headers: bearerHeaders(coordinator.jwt) } as const;
  }
  function accept(token: string) {
    return { method: "post", path: "/invitations/accept", body: { ...form, token } } as const;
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
    const { body: original } = await expectResponse<IssuedInvitation>(create(), 201);
    const old = await prisma.invitation.findUniqueOrThrow({ where: { id: original.invitationId } });
    expect(old.encryptedToken).not.toBeNull();
    await expectResponse(create({ email, phone: "81977776666" }), 409);

    const response = await expectResponse<{ revokedAt: string }>(revoke(original.invitationId), 200, {
      headers: { "Cache-Control": "no-store" },
    });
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
    expect((await expectResponse(view(original.invitationId), 200)).body).toMatchObject({
      status: "REVOKED",
      token: null,
      linkStatus: "CLOSED",
      email,
      phone,
    });
    expect((await expectResponse<ApiError>(accept(original.token), 410)).body.error.code).toBe("INVITATION_REVOKED");
    expect(await prisma.user.count({ where: { email } })).toBe(0);

    const correctedPhone = "81977776666";
    const { body: replacement } = await expectResponse<IssuedInvitation>(create({ email, phone: correctedPhone }), 201);
    expect(replacement.invitationId).not.toBe(original.invitationId);
    expect(replacement.token).not.toBe(original.token);
    expect(await prisma.invitation.count({ where: { email, revokedAt: null, usedAt: null } })).toBe(1);
    expect((await expectResponse<ApiError>(accept(original.token), 410)).body.error.code).toBe("INVITATION_REVOKED");
    const { body: account } = await expectResponse<{ userId: string }>(accept(replacement.token), 201);
    expect(await prisma.user.findUniqueOrThrow({ where: { id: account.userId } })).toMatchObject({
      email,
      phone: correctedPhone,
      role: UserRole.STUDENT,
    });
  });

  it("allows another active coordinator to revoke a legacy invitation and create one with a corrected email", async () => {
    const { invitationId, token } = await seed({ legacy: true });
    const other = await actor();
    await expectResponse(revoke(invitationId, other.jwt), 200);
    expect((await expectResponse(view(invitationId), 200)).body).toMatchObject({ status: "REVOKED", token: null });
    await expectResponse(accept(token), 410);
    await expectResponse(create({ email: "corrigido@example.com", phone }), 201);
    expect(await prisma.invitation.count()).toBe(2);
  });

  it("rejects repeated cancellations without changing the original revocation date", async () => {
    const { body } = await expectResponse<IssuedInvitation>(create(), 201);
    const first = await expectResponse<{ revokedAt: string }>(revoke(body.invitationId), 200);
    expect((await expectResponse<ApiError>(revoke(body.invitationId), 410)).body.error.code).toBe("INVITATION_REVOKED");
    expect((await prisma.invitation.findUniqueOrThrow({ where: { id: body.invitationId } })).revokedAt).toEqual(
      new Date(first.body.revokedAt),
    );
    expect(await prisma.invitation.count()).toBe(1);
  });

  it("rejects cancellation after an invitation is used without affecting the student account", async () => {
    const { body } = await expectResponse<IssuedInvitation>(create(), 201);
    const { body: accepted } = await expectResponse<{ userId: string }>(accept(body.token), 201);
    const before = await prisma.invitation.findUniqueOrThrow({ where: { id: body.invitationId } });
    expect((await expectResponse<ApiError>(revoke(body.invitationId), 409)).body.error.code).toBe(
      "INVITATION_ALREADY_USED",
    );
    expect(await prisma.invitation.findUniqueOrThrow({ where: { id: body.invitationId } })).toEqual(before);
    expect(await prisma.student.findUnique({ where: { userId: accepted.userId } })).not.toBeNull();
  });

  it("rejects expired invitations and leaves their state unchanged", async () => {
    const { invitationId } = await seed({ expired: true });
    const before = await prisma.invitation.findUniqueOrThrow({ where: { id: invitationId } });
    expect((await expectResponse<ApiError>(revoke(invitationId), 410)).body.error.code).toBe("INVITATION_EXPIRED");
    expect(await prisma.invitation.findUniqueOrThrow({ where: { id: invitationId } })).toEqual(before);
    expect((await expectResponse(view(invitationId), 200)).body).toMatchObject({ status: "EXPIRED", token: null });
  });

  it("rejects malformed, missing and non-student invitations", async () => {
    const teacher = await seed({ role: UserRole.TEACHER });
    const before = await prisma.invitation.findUniqueOrThrow({ where: { id: teacher.invitationId } });
    await expectResponse(revoke("invalid-id"), 400);
    await expectResponse(revoke(randomUUID()), 404);
    await expectResponse(revoke(teacher.invitationId), 404);
    expect(await prisma.invitation.findUniqueOrThrow({ where: { id: teacher.invitationId } })).toEqual(before);
  });

  it("requires an active coordinator from the JWT and does not change the invitation on access errors", async () => {
    const { body } = await expectResponse<IssuedInvitation>(create(), 201);
    const id = body.invitationId;
    const before = await prisma.invitation.findUniqueOrThrow({ where: { id } });
    await expectResponse({ method: "post", path: `/invitations/${id}/revoke` }, 401);
    await expectResponse(revoke(id, "invalid-token"), 401);
    await expectResponse(revoke(id, (await actor(UserRole.STUDENT)).jwt), 403);
    const teacher = await actor(UserRole.TEACHER);
    await expectResponse(revoke(id, teacher.jwt), 403);
    await expectResponse(revoke(id, tokens.sign({ sub: teacher.user.id.toString(), role: UserRole.COORDINATOR })), 401);
    await expectResponse(revoke(id, (await actor(UserRole.COORDINATOR, true)).jwt), 401);
    await expectResponse(revoke(id, tokens.sign({ sub: randomUUID(), role: UserRole.COORDINATOR })), 401);
    const revokedSession = (await actor()).jwt;
    tokens.revoke(revokedSession);
    await expectResponse(revoke(id, revokedSession), 401);
    expect(await prisma.invitation.findUniqueOrThrow({ where: { id } })).toEqual(before);
  });

  it("persists only one concurrent cancellation", async () => {
    const { body } = await expectResponse<IssuedInvitation>(create(), 201);
    const results = await Promise.all([makeRequest(revoke(body.invitationId)), makeRequest(revoke(body.invitationId))]);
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
    const { body } = await expectResponse<IssuedInvitation>(create(), 201);
    const [revocation, acceptance] = await Promise.all([
      makeRequest(revoke(body.invitationId)),
      makeRequest<{ userId: string }>(accept(body.token)),
    ]);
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
      makeRequest(revoke(invitationId)),
      makeRequest({
        method: "post",
        path: `/invitations/${invitationId}/reissue`,
        headers: bearerHeaders(coordinator.jwt),
      } as const),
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

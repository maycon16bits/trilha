import { SEVEN_DAYS_IN_MS } from "../../../application/tokens";
import { UserRole, UserStatus } from "../../../domain/identity/enums";
import {
  contacts,
  createTeacherInvitationsTestApp,
  teacherRoute,
} from "../../../test/create-teacher-invitations-test-app";
import {
  bearerHeaders,
  expectResponse,
  makeRequest,
  type ApiError,
  type IssuedInvitation,
} from "../../../test/make-request";

describe("POST /teacher-invitations (Prisma)", () => {
  const f = createTeacherInvitationsTestApp();

  it("persists only an invitation with normalized contacts and a recoverable teacher link", async () => {
    const { body } = await expectResponse<IssuedInvitation>(
      { ...f.post(teacherRoute), body: { email: contacts.email.toUpperCase(), phone: "(81) 98888-8888" } },
      201,
      { headers: { "Cache-Control": "no-store" } },
    );

    expect(body).toEqual({
      invitationId: expect.any(String),
      token: expect.any(String),
      expiresAt: expect.any(String),
    });
    const stored = await f.prisma.invitation.findUniqueOrThrow({ where: { id: body.invitationId } });
    expect(stored).toMatchObject({
      ...contacts,
      role: UserRole.TEACHER,
      invitedBy: f.coordinator.id,
      tokenHash: f.crypto.hashToken(body.token),
      usedAt: null,
      revokedAt: null,
      userId: null,
    });
    expect(f.cipher.decrypt(stored.encryptedToken!, stored.id)).toBe(body.token);
    expect(stored.expiresAt.toISOString()).toBe(body.expiresAt);
    expect(stored.expiresAt.getTime() - stored.createdAt.getTime()).toBe(SEVEN_DAYS_IN_MS);
    expect(await f.prisma.user.count({ where: { email: contacts.email } })).toBe(0);
    expect(await f.prisma.staffProfile.count()).toBe(1);
    expect(await f.prisma.student.count()).toBe(0);
  });

  it.each([
    { role: UserRole.TEACHER },
    { role: UserRole.COORDINATOR },
    { role: UserRole.STUDENT },
    { coordinatorId: "another-user" },
    { email: "invalid" },
    { phone: "123" },
  ])("rejects invalid or extra input %j", async (change) => {
    await expectResponse({ ...f.post(teacherRoute), body: { ...contacts, ...change } }, 400);
    expect(await f.prisma.invitation.count()).toBe(0);
  });

  it("rejects missing contacts", async () => {
    await expectResponse({ ...f.post(teacherRoute), body: { email: contacts.email } }, 400);
    await expectResponse({ ...f.post(teacherRoute), body: { phone: contacts.phone } }, 400);
  });

  it("rejects an email already linked to a user", async () => {
    const { body } = await expectResponse<ApiError>(
      { ...f.post(teacherRoute), body: { ...contacts, email: f.coordinator.email } },
      409,
    );
    expect(body.error.code).toBe("USER_EMAIL_ALREADY_EXISTS");
    expect(await f.prisma.invitation.count()).toBe(0);
  });

  it.each([
    [teacherRoute, teacherRoute],
    ["/invitations", teacherRoute],
    [teacherRoute, "/invitations"],
  ])("enforces one open invitation per email from %s to %s", async (first, second) => {
    await f.issue(contacts.email, first);
    const { body } = await expectResponse<ApiError>(
      { ...f.post(second), body: { ...contacts, email: contacts.email.toUpperCase() } },
      409,
    );
    expect(body.error.code).toBe("INVITATION_ALREADY_OPEN");
    expect(await f.prisma.invitation.count()).toBe(1);
  });

  it("allows only one concurrent invitation per email across profiles", async () => {
    const results = await Promise.all([
      makeRequest({ ...f.post(teacherRoute), body: contacts }),
      makeRequest({ ...f.post("/invitations"), body: contacts }),
    ]);
    expect(results.map((result) => result.status).sort()).toEqual([201, 409]);
    expect(await f.prisma.invitation.count()).toBe(1);
  });

  it("requires a staff profile to issue an invitation", async () => {
    const actor = await f.actor(UserRole.COORDINATOR, UserStatus.ACTIVE, false);
    await expectResponse(
      { method: "post", path: teacherRoute, headers: bearerHeaders(actor.jwt), body: contacts },
      401,
    );
    expect(await f.prisma.invitation.count()).toBe(0);
  });

  it("protects all management routes and rechecks coordinator status in the database", async () => {
    const { path } = await f.issue();
    const student = await f.actor(UserRole.STUDENT);
    const teacher = await f.actor(UserRole.TEACHER);
    const inactive = await f.actor(UserRole.COORDINATOR, UserStatus.INACTIVE);
    const routes = [
      () => ({ method: "post", path: teacherRoute, body: contacts }) as const,
      () => ({ method: "get", path: teacherRoute }) as const,
      () => ({ method: "get", path }) as const,
      () => ({ method: "post", path: path + "/revoke" }) as const,
      () => ({ method: "post", path: path + "/reissue" }) as const,
    ];
    for (const route of routes) {
      await expectResponse(route(), 401);
      await expectResponse({ ...route(), headers: bearerHeaders(student.jwt) }, 403);
      await expectResponse({ ...route(), headers: bearerHeaders(teacher.jwt) }, 403);
      await expectResponse({ ...route(), headers: bearerHeaders(inactive.jwt) }, 401);
    }
    expect(await f.prisma.invitation.count({ where: { revokedAt: null } })).toBe(1);
  });
});

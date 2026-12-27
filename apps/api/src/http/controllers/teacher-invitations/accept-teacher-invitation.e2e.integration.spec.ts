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
  type PaginatedResponse,
} from "../../../test/make-request";

describe("POST /teacher-invitations/accept (Prisma)", () => {
  const f = createTeacherInvitationsTestApp();
  const route = teacherRoute + "/accept";
  const form = { name: "Ana Silva", password: "Senha1234" };

  function accept(token: string, changes: Record<string, unknown> = {}) {
    return { method: "post", path: route, body: { token, ...form, ...changes } } as const;
  }

  it("registers a teacher without a session and allows login without student approval", async () => {
    const coordinatorPassword = "Coord1234";
    await f.prisma.user.update({
      where: { id: f.coordinator.id },
      data: { passwordHash: await f.crypto.hashPassword(coordinatorPassword) },
    });
    const login = await expectResponse<{ accessToken: string }>(
      { method: "post", path: "/auth/login", body: { email: f.coordinator.email, password: coordinatorPassword } },
      200,
    );
    const issued = await expectResponse<IssuedInvitation>(
      { method: "post", path: teacherRoute, headers: bearerHeaders(login.body.accessToken), body: contacts },
      201,
    );
    const { token, invitationId } = issued.body;
    await expectResponse(f.lookup(token), 200, { body: contacts });

    const { body } = await expectResponse<{ userId: string }>(accept(token), 201, {
      headers: { "Cache-Control": "no-store" },
    });
    expect(body).toEqual({ userId: expect.any(String), role: UserRole.TEACHER, status: UserStatus.ACTIVE });
    const teacher = await f.prisma.user.findUniqueOrThrow({
      where: { email: contacts.email },
      include: { staffProfile: true, student: true, invitation: true },
    });
    expect(teacher).toMatchObject({
      id: body.userId,
      name: form.name,
      ...contacts,
      role: UserRole.TEACHER,
      status: UserStatus.ACTIVE,
      staffProfile: { userId: body.userId, qualification: null, hiredAt: null },
      student: null,
      invitation: {
        id: invitationId,
        userId: body.userId,
        usedAt: expect.any(Date),
        revokedAt: null,
        encryptedToken: null,
        tokenHash: f.crypto.hashToken(token),
      },
    });
    expect(teacher.passwordHash).toMatch(/^scrypt\$/);
    expect(await f.prisma.emergencyContact.count()).toBe(0);
    const applications = await expectResponse<PaginatedResponse>(f.get("/student-applications"), 200);
    expect(applications.body.items).toEqual([]);
    expect(applications.body.pagination.total).toBe(0);

    const details = await expectResponse(f.get(teacherRoute + "/" + invitationId), 200);
    expect(details.body).toMatchObject({ status: "USED", linkStatus: "CLOSED", token: null });
    await expectResponse(f.lookup(token), 400);
    const replay = await expectResponse<ApiError>(accept(token), 409);
    expect(replay.body.error.code).toBe("INVITATION_ALREADY_USED");

    const teacherLogin = await expectResponse<{ accessToken: string }>(
      { method: "post", path: "/auth/login", body: { email: contacts.email, password: form.password } },
      200,
    );
    expect(f.tokens.verify(teacherLogin.body.accessToken)).toEqual({ sub: body.userId, role: UserRole.TEACHER });
    await expectResponse(
      { method: "get", path: teacherRoute, headers: bearerHeaders(teacherLogin.body.accessToken) },
      403,
    );
  });

  it("accepts a valid hash-only invitation", async () => {
    const { token } = await f.seed("legacy");
    await expectResponse(accept(token), 201);
    await expectResponse(f.lookup(token), 400);
  });

  it("rejects unknown and student tokens without consuming the student invitation", async () => {
    const student = await f.issue("student@example.com", "/invitations");
    const invalid = { error: { code: "INVALID_INVITATION", message: "Convite inválido" } };
    await expectResponse(accept("unknown"), 400, { body: invalid });
    await expectResponse(accept(student.token), 400, { body: invalid });
    await expectResponse({ method: "post", path: "/invitations/contacts", body: { token: student.token } }, 200);
    expect(await f.prisma.user.count()).toBe(1);
  });

  it.each([
    ["expired", 410, "INVITATION_EXPIRED"],
    ["revoked", 410, "INVITATION_REVOKED"],
    ["used", 409, "INVITATION_ALREADY_USED"],
  ] as const)("rejects a %s teacher invitation without modifying it", async (state, status, code) => {
    const { id, token } = await f.seed(state);
    const before = await f.prisma.invitation.findUniqueOrThrow({ where: { id } });
    const { body } = await expectResponse<ApiError>(accept(token), status);
    expect(body.error.code).toBe(code);
    expect(await f.prisma.invitation.findUniqueOrThrow({ where: { id } })).toEqual(before);
  });

  it.each([
    { email: "another@example.com" },
    { phone: "81977777777" },
    { role: UserRole.COORDINATOR },
    { status: UserStatus.INACTIVE },
    { userId: "another-user" },
    { qualification: "Matemática" },
    { hiredAt: "2026-12-24" },
    { emergencyContact: {} },
  ])("rejects extra fields %j without echoing credentials or consuming the link", async (extra) => {
    const { token } = await f.issue();
    const response = await expectResponse<ApiError>(accept(token, extra), 400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
    expect(JSON.stringify(response.body)).not.toContain(token);
    expect(JSON.stringify(response.body)).not.toContain(form.password);
    await expectResponse(f.lookup(token), 200, { body: contacts });
    expect(await f.prisma.user.count({ where: { email: contacts.email } })).toBe(0);
  });

  it("accepts a corrected submission after invalid forms and a weak password", async () => {
    const { id, token } = await f.issue();
    const before = await f.prisma.invitation.findUniqueOrThrow({ where: { id } });
    await expectResponse({ method: "post", path: route, body: form }, 400);
    await expectResponse(accept(token, { name: "   " }), 400);
    await expectResponse(accept(token, { name: "a".repeat(151) }), 400);
    await expectResponse(accept(token, { password: null }), 400);
    const weak = await expectResponse<ApiError>(accept(token, { password: "weak" }), 400);
    expect(weak.body.error.code).toBe("WEAK_PASSWORD");
    expect(await f.prisma.invitation.findUniqueOrThrow({ where: { id } })).toEqual(before);
    await expectResponse(accept(token), 201);
  });

  it("refuses a registered email without linking the existing account", async () => {
    const { token, id } = await f.issue();
    const existing = await f.prisma.user.create({
      data: { ...contacts, name: "Existing User", role: UserRole.STUDENT, passwordHash: "unused" },
    });
    const { body } = await expectResponse<ApiError>(accept(token), 409);
    expect(body.error.code).toBe("USER_EMAIL_ALREADY_EXISTS");
    expect(await f.prisma.staffProfile.findUnique({ where: { userId: existing.id } })).toBeNull();
    expect(await f.prisma.invitation.findUniqueOrThrow({ where: { id } })).toMatchObject({
      usedAt: null,
      userId: null,
      encryptedToken: expect.any(String),
    });
  });

  it("commits exactly one registration for concurrent submissions", async () => {
    const { token, id } = await f.issue();
    const results = await Promise.all([
      makeRequest<{ userId: string }>(accept(token)),
      makeRequest<{ userId: string }>(accept(token)),
    ]);
    expect(results.map((response) => response.status).sort()).toEqual([201, 409]);
    const winner = results.find((response) => response.status === 201)!;
    expect(await f.prisma.user.count({ where: { email: contacts.email } })).toBe(1);
    expect(await f.prisma.staffProfile.count()).toBe(2);
    expect(await f.prisma.staffProfile.findUnique({ where: { userId: winner.body.userId } })).not.toBeNull();
    expect(await f.prisma.invitation.findUniqueOrThrow({ where: { id } })).toMatchObject({
      userId: winner.body.userId,
      usedAt: expect.any(Date),
      encryptedToken: null,
    });
  });

  it("limits acceptance independently from public contact lookups", async () => {
    const { token } = await f.issue();
    for (let i = 0; i < 20; i++) await expectResponse(accept("unknown"), 400);
    await expectResponse(accept(token), 429, { headers: { "Retry-After": /\d+/ } });
    await expectResponse(f.lookup(token), 200, { body: contacts });
  });
});

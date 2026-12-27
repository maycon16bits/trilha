import request from "supertest";
import { UserRole, UserStatus } from "../../../domain/identity/enums";
import {
  contacts,
  createTeacherInvitationsTestApp,
  teacherRoute,
} from "../../../test/create-teacher-invitations-test-app";

describe("POST /teacher-invitations/accept (Prisma)", () => {
  const f = createTeacherInvitationsTestApp();
  const route = teacherRoute + "/accept";
  const form = { name: "Ana Silva", password: "Senha1234" };

  function accept(token: string, changes: Record<string, unknown> = {}) {
    return request(f.app)
      .post(route)
      .send({ token, ...form, ...changes });
  }

  it("registers a teacher without a session and allows login without student approval", async () => {
    const coordinatorPassword = "Coord1234";
    await f.prisma.user.update({
      where: { id: f.coordinator.id },
      data: { passwordHash: await f.crypto.hashPassword(coordinatorPassword) },
    });
    const login = await request(f.app)
      .post("/auth/login")
      .send({ email: f.coordinator.email, password: coordinatorPassword })
      .expect(200);
    const issued = await request(f.app)
      .post(teacherRoute)
      .auth(login.body.accessToken, { type: "bearer" })
      .send(contacts)
      .expect(201);
    const { token, invitationId } = issued.body;
    await f.lookup(token).expect(200, contacts);

    const { body } = await accept(token).expect(201).expect("Cache-Control", "no-store");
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
    const applications = await f.get("/student-applications").expect(200);
    expect(applications.body.items).toEqual([]);
    expect(applications.body.pagination.total).toBe(0);

    const details = await f.get(teacherRoute + "/" + invitationId).expect(200);
    expect(details.body).toMatchObject({ status: "USED", linkStatus: "CLOSED", token: null });
    await f.lookup(token).expect(400);
    const replay = await accept(token).expect(409);
    expect(replay.body.error.code).toBe("INVITATION_ALREADY_USED");

    const teacherLogin = await request(f.app)
      .post("/auth/login")
      .send({ email: contacts.email, password: form.password })
      .expect(200);
    expect(f.tokens.verify(teacherLogin.body.accessToken)).toEqual({ sub: body.userId, role: UserRole.TEACHER });
    await request(f.app).get(teacherRoute).auth(teacherLogin.body.accessToken, { type: "bearer" }).expect(403);
  });

  it("accepts a valid hash-only invitation", async () => {
    const { token } = await f.seed("legacy");
    await accept(token).expect(201);
    await f.lookup(token).expect(400);
  });

  it("rejects unknown and student tokens without consuming the student invitation", async () => {
    const student = await f.issue("student@example.com", "/invitations");
    const invalid = { error: { code: "INVALID_INVITATION", message: "Convite inválido" } };
    await accept("unknown").expect(400, invalid);
    await accept(student.token).expect(400, invalid);
    await request(f.app).post("/invitations/contacts").send({ token: student.token }).expect(200);
    expect(await f.prisma.user.count()).toBe(1);
  });

  it.each([
    ["expired", 410, "INVITATION_EXPIRED"],
    ["revoked", 410, "INVITATION_REVOKED"],
    ["used", 409, "INVITATION_ALREADY_USED"],
  ] as const)("rejects a %s teacher invitation without modifying it", async (state, status, code) => {
    const { id, token } = await f.seed(state);
    const before = await f.prisma.invitation.findUniqueOrThrow({ where: { id } });
    const { body } = await accept(token).expect(status);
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
    const response = await accept(token, extra).expect(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
    expect(response.text).not.toContain(token);
    expect(response.text).not.toContain(form.password);
    await f.lookup(token).expect(200, contacts);
    expect(await f.prisma.user.count({ where: { email: contacts.email } })).toBe(0);
  });

  it("accepts a corrected submission after invalid forms and a weak password", async () => {
    const { id, token } = await f.issue();
    const before = await f.prisma.invitation.findUniqueOrThrow({ where: { id } });
    await request(f.app).post(route).send(form).expect(400);
    await accept(token, { name: "   " }).expect(400);
    await accept(token, { name: "a".repeat(151) }).expect(400);
    await accept(token, { password: null }).expect(400);
    const weak = await accept(token, { password: "weak" }).expect(400);
    expect(weak.body.error.code).toBe("WEAK_PASSWORD");
    expect(await f.prisma.invitation.findUniqueOrThrow({ where: { id } })).toEqual(before);
    await accept(token).expect(201);
  });

  it("refuses a registered email without linking the existing account", async () => {
    const { token, id } = await f.issue();
    const existing = await f.prisma.user.create({
      data: { ...contacts, name: "Existing User", role: UserRole.STUDENT, passwordHash: "unused" },
    });
    const { body } = await accept(token).expect(409);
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
    const results = await Promise.all([accept(token), accept(token)]);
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
    for (let i = 0; i < 20; i++) await accept("unknown").expect(400);
    await accept(token).expect(429).expect("Retry-After", /\d+/);
    await f.lookup(token).expect(200, contacts);
  });
});

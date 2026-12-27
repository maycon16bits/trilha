import { randomUUID } from "node:crypto";
import request from "supertest";
import { UserRole, UserStatus } from "../../../domain/identity/enums";
import {
  contacts,
  createTeacherInvitationsTestApp,
  teacherRoute,
} from "../../../test/create-teacher-invitations-test-app";

describe("GET /teachers/me (Prisma)", () => {
  const f = createTeacherInvitationsTestApp();
  const route = "/teachers/me";
  const password = "Senha1234";

  function profile(accessToken: string) {
    return request(f.app).get(route).auth(accessToken, { type: "bearer" });
  }

  async function registerTeacher() {
    const { token } = await f.issue();
    const { body } = await request(f.app)
      .post(teacherRoute + "/accept")
      .send({ token, name: "Ana Silva", password })
      .expect(201);
    return body.userId as string;
  }

  function login(email: string, password: string) {
    return request(f.app).post("/auth/login").send({ email, password });
  }

  it("lets a newly registered teacher sign in, read their own profile and log out", async () => {
    const userId = await registerTeacher();
    const { body } = await login(contacts.email, password).expect(200);
    const accessToken = body.accessToken as string;

    await profile(accessToken)
      .expect("Cache-Control", "no-store")
      .expect(200, { userId, name: "Ana Silva", ...contacts, role: UserRole.TEACHER });

    await request(f.app).post("/auth/logout").auth(accessToken, { type: "bearer" }).expect(204);
    await profile(accessToken).expect(401);
  });

  it("rejects an unknown email, a wrong password and an inactive account at login", async () => {
    const userId = await registerTeacher();
    const invalid = { error: { code: "INVALID_CREDENTIALS", message: "Credenciais inválidas" } };

    await login("unknown@example.com", password).expect(401, invalid);
    await login(contacts.email, "Other1234").expect(401, invalid);
    await f.prisma.user.update({ where: { id: userId }, data: { status: UserStatus.INACTIVE } });
    await login(contacts.email, password).expect(401, invalid);
  });

  it("ignores other user IDs and reads current contact details from the authenticated account", async () => {
    const teacher = await f.actor(UserRole.TEACHER);
    const other = await f.actor(UserRole.TEACHER);
    const details = { name: "Maria Santos", email: "maria@example.com", phone: "81977777777" };
    await profile(teacher.jwt).expect(200);
    await f.prisma.user.update({ where: { id: teacher.id }, data: details });

    await profile(teacher.jwt)
      .query({ userId: other.id, teacherId: other.id })
      .expect(200, { userId: teacher.id, ...details, role: UserRole.TEACHER });
  });

  it("rejects missing and invalid access tokens", async () => {
    await request(f.app).get(route).expect(401);
    await profile("invalid").expect(401);
  });

  it("rejects an expired teacher session", async () => {
    const teacher = await f.actor(UserRole.TEACHER);
    const clock = jest.spyOn(Date, "now").mockReturnValue(Date.now() - 16 * 60_000);
    let token: string;
    try {
      token = f.tokens.sign({ sub: teacher.id, role: UserRole.TEACHER });
    } finally {
      clock.mockRestore();
    }

    await profile(token).expect(401);
  });

  it.each([UserRole.STUDENT, UserRole.COORDINATOR])("forbids a valid %s session", async (role) => {
    const actor = await f.actor(role);

    await profile(actor.jwt).expect(403);
  });

  it("rejects a teacher token when its account no longer exists", async () => {
    const token = f.tokens.sign({ sub: randomUUID(), role: UserRole.TEACHER });

    await profile(token).expect(401);
  });

  it.each([{ status: UserStatus.INACTIVE }, { role: UserRole.COORDINATOR }])(
    "rejects an existing session after the account changes to %j",
    async (data) => {
      const teacher = await f.actor(UserRole.TEACHER);
      await profile(teacher.jwt).expect(200);
      await f.prisma.user.update({ where: { id: teacher.id }, data });

      const { body } = await profile(teacher.jwt).expect(401);
      expect(body.error.code).toBe("UNAUTHORIZED");
    },
  );

  it("returns 404 for a teacher without a staff profile", async () => {
    const teacher = await f.actor(UserRole.TEACHER, UserStatus.ACTIVE, false);

    const { body } = await profile(teacher.jwt).expect(404);
    expect(body.error.code).toBe("TEACHER_PROFILE_NOT_FOUND");
  });
});

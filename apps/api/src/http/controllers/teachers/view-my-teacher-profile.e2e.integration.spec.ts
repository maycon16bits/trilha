import { randomUUID } from "node:crypto";
import { UserRole, UserStatus } from "../../../domain/identity/enums";
import {
  contacts,
  createTeacherInvitationsTestApp,
  teacherRoute,
} from "../../../test/create-teacher-invitations-test-app";
import { bearerHeaders, expectResponse, type ApiError } from "../../../test/make-request";

describe("GET /teachers/me (Prisma)", () => {
  const f = createTeacherInvitationsTestApp();
  const route = "/teachers/me";
  const password = "Senha1234";

  function profile(accessToken: string) {
    return { method: "get", path: route, headers: bearerHeaders(accessToken) } as const;
  }

  async function registerTeacher() {
    const { token } = await f.issue();
    const { body } = await expectResponse<{ userId: string }>(
      { method: "post", path: teacherRoute + "/accept", body: { token, name: "Ana Silva", password } },
      201,
    );
    return body.userId;
  }

  function login(email: string, password: string) {
    return { method: "post", path: "/auth/login", body: { email, password } } as const;
  }

  it("lets a newly registered teacher sign in, read their own profile and log out", async () => {
    const userId = await registerTeacher();
    const { body } = await expectResponse<{ accessToken: string }>(login(contacts.email, password), 200);
    const accessToken = body.accessToken;

    await expectResponse(profile(accessToken), 200, {
      body: { userId, name: "Ana Silva", ...contacts, role: UserRole.TEACHER },
      headers: { "Cache-Control": "no-store" },
    });

    await expectResponse({ method: "post", path: "/auth/logout", headers: bearerHeaders(accessToken) }, 204);
    await expectResponse(profile(accessToken), 401);
  });

  it("rejects an unknown email, a wrong password and an inactive account at login", async () => {
    const userId = await registerTeacher();
    const invalid = { error: { code: "INVALID_CREDENTIALS", message: "Credenciais inválidas" } };

    await expectResponse(login("unknown@example.com", password), 401, { body: invalid });
    await expectResponse(login(contacts.email, "Other1234"), 401, { body: invalid });
    await f.prisma.user.update({ where: { id: userId }, data: { status: UserStatus.INACTIVE } });
    await expectResponse(login(contacts.email, password), 401, { body: invalid });
  });

  it("ignores other user IDs and reads current contact details from the authenticated account", async () => {
    const teacher = await f.actor(UserRole.TEACHER);
    const other = await f.actor(UserRole.TEACHER);
    const details = { name: "Maria Santos", email: "maria@example.com", phone: "81977777777" };
    await expectResponse(profile(teacher.jwt), 200);
    await f.prisma.user.update({ where: { id: teacher.id }, data: details });

    await expectResponse({ ...profile(teacher.jwt), query: { userId: other.id, teacherId: other.id } }, 200, {
      body: { userId: teacher.id, ...details, role: UserRole.TEACHER },
    });
  });

  it("rejects missing and invalid access tokens", async () => {
    await expectResponse({ method: "get", path: route }, 401);
    await expectResponse(profile("invalid"), 401);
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

    await expectResponse(profile(token), 401);
  });

  it.each([UserRole.STUDENT, UserRole.COORDINATOR])("forbids a valid %s session", async (role) => {
    const actor = await f.actor(role);

    await expectResponse(profile(actor.jwt), 403);
  });

  it("rejects a teacher token when its account no longer exists", async () => {
    const token = f.tokens.sign({ sub: randomUUID(), role: UserRole.TEACHER });

    await expectResponse(profile(token), 401);
  });

  it.each([{ status: UserStatus.INACTIVE }, { role: UserRole.COORDINATOR }])(
    "rejects an existing session after the account changes to %j",
    async (data) => {
      const teacher = await f.actor(UserRole.TEACHER);
      await expectResponse(profile(teacher.jwt), 200);
      await f.prisma.user.update({ where: { id: teacher.id }, data });

      const { body } = await expectResponse<ApiError>(profile(teacher.jwt), 401);
      expect(body.error.code).toBe("UNAUTHORIZED");
    },
  );

  it("returns 404 for a teacher without a staff profile", async () => {
    const teacher = await f.actor(UserRole.TEACHER, UserStatus.ACTIVE, false);

    const { body } = await expectResponse<ApiError>(profile(teacher.jwt), 404);
    expect(body.error.code).toBe("TEACHER_PROFILE_NOT_FOUND");
  });
});

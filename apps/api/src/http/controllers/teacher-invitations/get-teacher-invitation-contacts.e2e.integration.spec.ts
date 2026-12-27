import {
  contacts,
  createTeacherInvitationsTestApp,
  teacherRoute,
} from "../../../test/create-teacher-invitations-test-app";
import { expectResponse, type ApiError } from "../../../test/make-request";

describe("POST /teacher-invitations/contacts (Prisma)", () => {
  const f = createTeacherInvitationsTestApp();
  const invalid = { error: { code: "INVALID_INVITATION", message: "Convite inválido" } };

  it("reads only contacts repeatedly without a session or any change to the invitation", async () => {
    const { token, id } = await f.issue();
    const before = await f.prisma.invitation.findUniqueOrThrow({ where: { id } });
    await expectResponse(f.lookup(token), 200, { body: contacts, headers: { "Cache-Control": "no-store" } });
    await expectResponse(f.lookup(token), 200, { body: contacts });
    expect(await f.prisma.invitation.findUniqueOrThrow({ where: { id } })).toEqual(before);
    expect(await f.prisma.user.count({ where: { email: contacts.email } })).toBe(0);
    await expectResponse(f.lookup(token + "x"), 400, { body: invalid });
  });

  it.each(["used", "expired", "revoked"] as const)("hides contacts of a %s invitation", async (state) => {
    const { token } = await f.seed(state);
    await expectResponse(f.lookup(token), 400, { body: invalid });
  });

  it("isolates public contact lookups and refuses a teacher token in student registration", async () => {
    const teacher = await f.issue();
    const student = await f.issue("student@example.com", "/invitations");
    await expectResponse(f.lookup(student.token), 400, { body: invalid });
    await expectResponse({ method: "post", path: "/invitations/contacts", body: { token: teacher.token } }, 400, {
      body: invalid,
    });
    await expectResponse(
      {
        method: "post",
        path: "/invitations/accept",
        body: {
          token: teacher.token,
          name: "Test Student",
          password: "senha1234",
          birthDate: "2005-01-01",
          educationLevel: "HIGH_SCHOOL_3",
          schoolName: "Escola Estadual",
          schoolSituation: "STUDYING",
          schoolType: "PUBLIC",
          emergencyContact: { name: "Test Guardian", relationship: "mãe", phone: "81988887777", isGuardian: true },
        },
      },
      400,
      { body: invalid },
    );
    await expectResponse(f.lookup(teacher.token), 200, { body: contacts });
    expect(await f.prisma.student.count()).toBe(0);
  });

  it.each([{}, { token: "" }, { token: "   " }, { token: 1 }, { token: null }])(
    "rejects invalid token input %j",
    async (body) => {
      const response = await expectResponse<ApiError>({ method: "post", path: teacherRoute + "/contacts", body }, 400);
      expect(response.body.error.code).toBe("VALIDATION_ERROR");
    },
  );

  it("refuses extra fields without echoing their values", async () => {
    const { token } = await f.issue();
    const response = await expectResponse<ApiError>(
      { method: "post", path: teacherRoute + "/contacts", body: { token, ...contacts } },
      400,
    );
    for (const value of [token, contacts.email, contacts.phone])
      expect(JSON.stringify(response.body)).not.toContain(value);
  });

  it("limits public contacts to 20 per IP per minute independently of the student flow", async () => {
    const { token } = await f.issue();
    const student = await f.issue("student@example.com", "/invitations");
    for (let i = 0; i < 20; i++) await expectResponse(f.lookup(token), 200);
    await expectResponse(f.lookup(token), 429, { headers: { "Retry-After": /\d+/ } });
    await expectResponse({ method: "post", path: "/invitations/contacts", body: { token: student.token } }, 200);
  });
});

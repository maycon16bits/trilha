import request from "supertest";
import {
  contacts,
  createTeacherInvitationsTestApp,
  teacherRoute,
} from "../../../test/create-teacher-invitations-test-app";

describe("POST /teacher-invitations/contacts (Prisma)", () => {
  const f = createTeacherInvitationsTestApp();
  const invalid = { error: { code: "INVALID_INVITATION", message: "Convite inválido" } };

  it("reads only contacts repeatedly without a session or any change to the invitation", async () => {
    const { token, id } = await f.issue();
    const before = await f.prisma.invitation.findUniqueOrThrow({ where: { id } });
    await f.lookup(token).expect(200, contacts).expect("Cache-Control", "no-store");
    await f.lookup(token).expect(200, contacts);
    expect(await f.prisma.invitation.findUniqueOrThrow({ where: { id } })).toEqual(before);
    expect(await f.prisma.user.count({ where: { email: contacts.email } })).toBe(0);
    await f.lookup(token + "x").expect(400, invalid);
  });

  it.each(["used", "expired", "revoked"] as const)("hides contacts of a %s invitation", async (state) => {
    const { token } = await f.seed(state);
    await f.lookup(token).expect(400, invalid);
  });

  it("isolates public contact lookups and refuses a teacher token in student registration", async () => {
    const teacher = await f.issue();
    const student = await f.issue("student@example.com", "/invitations");
    await f.lookup(student.token).expect(400, invalid);
    await request(f.app).post("/invitations/contacts").send({ token: teacher.token }).expect(400, invalid);
    await request(f.app)
      .post("/invitations/accept")
      .send({
        token: teacher.token,
        name: "Test Student",
        password: "senha1234",
        birthDate: "2005-01-01",
        educationLevel: "HIGH_SCHOOL_3",
        schoolName: "Escola Estadual",
        schoolSituation: "STUDYING",
        schoolType: "PUBLIC",
        emergencyContact: { name: "Test Guardian", relationship: "mãe", phone: "81988887777", isGuardian: true },
      })
      .expect(400, invalid);
    await f.lookup(teacher.token).expect(200, contacts);
    expect(await f.prisma.student.count()).toBe(0);
  });

  it.each([{}, { token: "" }, { token: "   " }, { token: 1 }, { token: null }])(
    "rejects invalid token input %j",
    async (body) => {
      const response = await request(f.app)
        .post(teacherRoute + "/contacts")
        .send(body)
        .expect(400);
      expect(response.body.error.code).toBe("VALIDATION_ERROR");
    },
  );

  it("refuses extra fields without echoing their values", async () => {
    const { token } = await f.issue();
    const response = await request(f.app)
      .post(teacherRoute + "/contacts")
      .send({ token, ...contacts })
      .expect(400);
    for (const value of [token, contacts.email, contacts.phone]) expect(response.text).not.toContain(value);
  });

  it("limits public contacts to 20 per IP per minute independently of the student flow", async () => {
    const { token } = await f.issue();
    const student = await f.issue("student@example.com", "/invitations");
    for (let i = 0; i < 20; i++) await f.lookup(token).expect(200);
    await f.lookup(token).expect(429).expect("Retry-After", /\d+/);
    await request(f.app).post("/invitations/contacts").send({ token: student.token }).expect(200);
  });
});

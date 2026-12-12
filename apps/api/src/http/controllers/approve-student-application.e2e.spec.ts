import { ApproveStudentApplicationUseCase } from "../../application/identity/Student";
import { randomBytes, randomUUID } from "node:crypto";
import request from "supertest";
import { createStudentApplicationsTestApp } from "../../test/create-student-applications-test-app";
import { Student } from "../../domain/identity/entities/student.entity";
import { User } from "../../domain/identity/entities/user.entity";
import { ApprovalStatus, EducationLevel, SchoolSituation, UserRole } from "../../domain/identity/enums";
import { JwtAccessTokenService } from "../../infrastructure/security/jwt-access-token.service";
import { InMemoryStudentRepository } from "../../test/repositories/in-memory-student.repository";
import { InMemoryUserRepository } from "../../test/repositories/in-memory-user.repository";

describe("POST /student-applications/:studentId/approve", () => {
  const now = new Date("2026-12-08T12:00:00Z");
  const tokens = new JwtAccessTokenService(randomBytes(32));
  let app: ReturnType<typeof createStudentApplicationsTestApp>;
  let users: InMemoryUserRepository;
  let students: InMemoryStudentRepository;
  let coordinator: User;
  let applicant: User;
  let route: string;

  function createUser(role: UserRole) {
    return User.create(
      { role, name: "Maria Silva", email: `${role}@example.com`, phone: "81999998888", passwordHash: "unused" },
      now,
    );
  }

  function bearer(user: User) {
    return `Bearer ${tokens.sign({ sub: user.id.toString(), role: user.role })}`;
  }

  beforeEach(async () => {
    users = new InMemoryUserRepository();
    students = new InMemoryStudentRepository();
    coordinator = createUser(UserRole.COORDINATOR);
    applicant = createUser(UserRole.STUDENT);
    await users.add(coordinator);
    await users.add(applicant);
    await students.add(
      Student.create(
        {
          userId: applicant.id,
          birthDate: new Date("2007-01-01"),
          educationLevel: EducationLevel.HIGH_SCHOOL_3,
          schoolName: "Escola Estadual",
          schoolSituation: SchoolSituation.STUDYING,
          emergencyContact: { name: "Joana Silva", relationship: "mãe", phone: "81988887777", isGuardian: true },
        },
        now,
      ),
    );

    route = `/student-applications/${applicant.id}/approve`;
    app = createStudentApplicationsTestApp({
      accessTokenVerifier: tokens,
      services: [
        { id: ApproveStudentApplicationUseCase, value: new ApproveStudentApplicationUseCase(users, students) },
      ],
    });
  });

  it("approves a pending application when requested by an active coordinator", async () => {
    await request(app)
      .post(route)
      .set("Authorization", bearer(coordinator))
      .expect(200, { studentId: applicant.id.toString(), approvalStatus: ApprovalStatus.APPROVED });

    expect((await students.findById(applicant.id))?.toJSON()).toMatchObject({
      approvalStatus: ApprovalStatus.APPROVED,
      decidedBy: coordinator.id.toString(),
      decidedAt: expect.any(Date),
    });
  });

  it("returns 401 when the JWT is missing", async () => {
    await request(app).post(route).expect(401);
  });

  it.each([UserRole.STUDENT, UserRole.TEACHER])("returns 403 for a %s", async (role) => {
    const actor = role === UserRole.STUDENT ? applicant : createUser(role);
    if (role === UserRole.TEACHER) await users.add(actor);

    await request(app).post(route).set("Authorization", bearer(actor)).expect(403);

    expect((await students.findById(applicant.id))?.approvalStatus).toBe(ApprovalStatus.PENDING);
  });

  it("returns 401 for an inactive coordinator", async () => {
    coordinator.deactivate(now);
    await users.save(coordinator);

    await request(app).post(route).set("Authorization", bearer(coordinator)).expect(401);

    expect((await students.findById(applicant.id))?.approvalStatus).toBe(ApprovalStatus.PENDING);
  });

  it("returns 404 when the application does not exist", async () => {
    await request(app)
      .post(`/student-applications/${randomUUID()}/approve`)
      .set("Authorization", bearer(coordinator))
      .expect(404);
  });

  it("returns 400 when the student ID is invalid", async () => {
    const response = await request(app)
      .post("/student-applications/invalid-id/approve")
      .set("Authorization", bearer(coordinator))
      .expect(400);
    expect(response.body.error.code).toBe("BAD_REQUEST");
  });

  it("returns 409 on a repeated approval and preserves the original decision", async () => {
    await request(app).post(route).set("Authorization", bearer(coordinator)).expect(200);
    const originalDecision = (await students.findById(applicant.id))?.toJSON();

    await request(app).post(route).set("Authorization", bearer(coordinator)).expect(409);

    expect((await students.findById(applicant.id))?.toJSON()).toEqual(originalDecision);
  });

  it("returns 409 when the application has already been rejected", async () => {
    const student = (await students.findById(applicant.id))!;
    student.reject(coordinator.id, "Dados inconsistentes", now);
    await students.save(student);

    await request(app).post(route).set("Authorization", bearer(coordinator)).expect(409);

    expect((await students.findById(applicant.id))?.toJSON()).toEqual(student.toJSON());
  });
});

import {
  ViewStudentApplicationUseCase,
  RequestStudentApplicationCorrectionUseCase,
  ViewStudentApplicationCorrectionUseCase,
  SubmitStudentApplicationCorrectionUseCase,
  RejectStudentApplicationUseCase,
} from "../../application/identity/Student";
import { StudentApplicationsController } from "./student-applications.controller";
import { randomBytes, randomUUID } from "node:crypto";
import request from "supertest";
import { createApp } from "../../app";
import { Student } from "../../domain/identity/entities/student.entity";
import { User } from "../../domain/identity/entities/user.entity";
import { ApprovalStatus, EducationLevel, SchoolSituation, UserRole } from "../../domain/identity/enums";
import { JwtAccessTokenService } from "../../infrastructure/security/jwt-access-token.service";
import { InMemoryStudentRepository } from "../../test/repositories/in-memory-student.repository";
import { InMemoryUserRepository } from "../../test/repositories/in-memory-user.repository";

describe("POST /student-applications/:studentId/reject", () => {
  const now = new Date("2026-12-08T12:00:00Z");
  const reason = "Os dados apresentados pertencem a outra pessoa.";
  const tokens = new JwtAccessTokenService(randomBytes(32));
  let app: ReturnType<typeof createApp>;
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

    route = `/student-applications/${applicant.id}/reject`;
    app = createApp({
      prisma: { $queryRaw: jest.fn() },
      accessTokenVerifier: tokens,
      controllers: [StudentApplicationsController],
      services: [
        { id: RejectStudentApplicationUseCase, value: new RejectStudentApplicationUseCase(users, students) },
        { id: ViewStudentApplicationUseCase, value: null },
        { id: RequestStudentApplicationCorrectionUseCase, value: null },
        { id: ViewStudentApplicationCorrectionUseCase, value: null },
        { id: SubmitStudentApplicationCorrectionUseCase, value: null },
      ],
    });
  });

  it("rejects a pending application when requested by an active coordinator", async () => {
    await request(app)
      .post(route)
      .set("Authorization", bearer(coordinator))
      .send({ reason: `  ${reason}  ` })
      .expect(200, { studentId: applicant.id.toString(), approvalStatus: ApprovalStatus.REJECTED });

    expect((await students.findById(applicant.id))?.toJSON()).toMatchObject({
      approvalStatus: ApprovalStatus.REJECTED,
      rejectionReason: reason,
      decidedBy: coordinator.id.toString(),
      decidedAt: expect.any(Date),
    });
  });

  it("returns 401 when the JWT is missing", async () => {
    await request(app).post(route).send({ reason }).expect(401);
  });

  it.each([UserRole.STUDENT, UserRole.TEACHER])("returns 403 for a %s", async (role) => {
    const actor = role === UserRole.STUDENT ? applicant : createUser(role);
    if (role === UserRole.TEACHER) await users.add(actor);

    await request(app).post(route).set("Authorization", bearer(actor)).send({ reason }).expect(403);

    expect((await students.findById(applicant.id))?.approvalStatus).toBe(ApprovalStatus.PENDING);
  });

  it("returns 401 for an inactive coordinator", async () => {
    coordinator.deactivate(now);
    await users.save(coordinator);

    await request(app).post(route).set("Authorization", bearer(coordinator)).send({ reason }).expect(401);

    expect((await students.findById(applicant.id))?.approvalStatus).toBe(ApprovalStatus.PENDING);
  });

  it("returns 404 when the application does not exist", async () => {
    await request(app)
      .post(`/student-applications/${randomUUID()}/reject`)
      .set("Authorization", bearer(coordinator))
      .send({ reason })
      .expect(404);
  });

  it("returns 400 when the student ID is invalid", async () => {
    const response = await request(app)
      .post("/student-applications/invalid-id/reject")
      .set("Authorization", bearer(coordinator))
      .send({ reason })
      .expect(400);
    expect(response.body.error.code).toBe("BAD_REQUEST");
  });

  it.each([{ reason: 123 }, {}, { reason: "   " }])("returns 400 for an invalid reason in %j", async (body) => {
    const response = await request(app).post(route).set("Authorization", bearer(coordinator)).send(body).expect(400);
    expect(response.body.error.code).toBe("INVALID_STUDENT");

    expect((await students.findById(applicant.id))?.approvalStatus).toBe(ApprovalStatus.PENDING);
  });

  it("returns 409 when the application has already been rejected", async () => {
    await request(app).post(route).set("Authorization", bearer(coordinator)).send({ reason }).expect(200);
    await request(app)
      .post(route)
      .set("Authorization", bearer(coordinator))
      .send({ reason: "Outro motivo" })
      .expect(409);

    expect((await students.findById(applicant.id))?.rejectionReason).toBe(reason);
  });
});

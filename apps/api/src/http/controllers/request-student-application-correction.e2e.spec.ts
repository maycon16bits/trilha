import {
  ViewStudentApplicationUseCase,
  RejectStudentApplicationUseCase,
  ViewStudentApplicationCorrectionUseCase,
  SubmitStudentApplicationCorrectionUseCase,
  RequestStudentApplicationCorrectionUseCase,
  type StudentApplicationCorrectionRequest,
} from "../../application/identity/Student";
import { StudentApplicationsController } from "./student-applications.controller";
import { randomBytes, randomUUID } from "node:crypto";
import request from "supertest";
import { createApp } from "../../app";
import { Student } from "../../domain/identity/entities/student.entity";
import { User } from "../../domain/identity/entities/user.entity";
import { ApprovalStatus, EducationLevel, SchoolSituation, UserRole } from "../../domain/identity/enums";
import { CryptoService } from "../../infrastructure/security/crypto.service";
import { JwtAccessTokenService } from "../../infrastructure/security/jwt-access-token.service";
import { InMemoryStudentRepository } from "../../test/repositories/in-memory-student.repository";
import { InMemoryUserRepository } from "../../test/repositories/in-memory-user.repository";

describe("POST /student-applications/:studentId/request-correction", () => {
  const now = new Date("2026-12-08T12:00:00Z");
  const fields = ["schoolName", "emergencyContact.phone"];
  const crypto = new CryptoService();
  const saveCorrection = jest.fn(async (correction: StudentApplicationCorrectionRequest) => {
    const student = await students.findById(correction.studentId);
    if (!student || student.approvalStatus !== ApprovalStatus.PENDING) return false;
    await students.save(
      Student.restore(
        {
          ...student.toJSON(),
          decidedBy: student.decidedBy,
          emergencyContact: student.emergencyContact,
          approvalStatus: ApprovalStatus.CORRECTION_REQUESTED,
        },
        student.id,
      ),
    );
    return true;
  });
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
    saveCorrection.mockClear();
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

    route = `/student-applications/${applicant.id}/request-correction`;
    app = createApp({
      prisma: { $queryRaw: jest.fn() },
      accessTokenVerifier: tokens,
      controllers: [StudentApplicationsController],
      services: [
        {
          id: RequestStudentApplicationCorrectionUseCase,
          value: new RequestStudentApplicationCorrectionUseCase(
            users,
            students,
            { createForPendingApplication: saveCorrection },
            crypto,
          ),
        },
        { id: ViewStudentApplicationUseCase, value: null },
        { id: RejectStudentApplicationUseCase, value: null },
        { id: ViewStudentApplicationCorrectionUseCase, value: null },
        { id: SubmitStudentApplicationCorrectionUseCase, value: null },
      ],
    });
  });

  it("creates a correction request and returns its token", async () => {
    const response = await request(app)
      .post(route)
      .set("Authorization", bearer(coordinator))
      .send({ fields })
      .expect(201)
      .expect("Cache-Control", "no-store");

    expect(response.body).toEqual({
      correctionRequestId: expect.any(String),
      studentId: applicant.id.toString(),
      approvalStatus: ApprovalStatus.CORRECTION_REQUESTED,
      token: expect.any(String),
      expiresAt: expect.any(String),
    });
    expect(saveCorrection).toHaveBeenCalledWith(
      expect.objectContaining({
        coordinatorId: coordinator.id,
        studentId: applicant.id,
        fields,
        tokenHash: crypto.hashToken(response.body.token),
      }),
    );
    expect((await students.findById(applicant.id))?.approvalStatus).toBe(ApprovalStatus.CORRECTION_REQUESTED);
  });

  it("returns 401 when the JWT is missing", async () => {
    await request(app).post(route).send({ fields }).expect(401);
    expect(saveCorrection).not.toHaveBeenCalled();
  });

  it("returns 403 for a student", async () => {
    await request(app).post(route).set("Authorization", bearer(applicant)).send({ fields }).expect(403);
    expect(saveCorrection).not.toHaveBeenCalled();
  });

  it("returns 401 for an inactive coordinator", async () => {
    coordinator.deactivate(now);
    await users.save(coordinator);
    await request(app).post(route).set("Authorization", bearer(coordinator)).send({ fields }).expect(401);
    expect(saveCorrection).not.toHaveBeenCalled();
  });

  it("returns 404 for an unknown application", async () => {
    await request(app)
      .post(`/student-applications/${randomUUID()}/request-correction`)
      .set("Authorization", bearer(coordinator))
      .send({ fields })
      .expect(404);
  });

  it("returns 400 for an invalid student ID", async () => {
    await request(app)
      .post("/student-applications/invalid-id/request-correction")
      .set("Authorization", bearer(coordinator))
      .send({ fields })
      .expect(400);
  });

  it.each([{}, { fields: [] }, { fields: ["schoolName", "email"] }])(
    "returns 400 for invalid input %j",
    async (body) => {
      await request(app).post(route).set("Authorization", bearer(coordinator)).send(body).expect(400);
      expect(saveCorrection).not.toHaveBeenCalled();
    },
  );

  it("returns 409 when the application already has an open correction request", async () => {
    await request(app).post(route).set("Authorization", bearer(coordinator)).send({ fields }).expect(201);
    await request(app).post(route).set("Authorization", bearer(coordinator)).send({ fields }).expect(409);
    expect(saveCorrection).toHaveBeenCalledTimes(1);
  });
});

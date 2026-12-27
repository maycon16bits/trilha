import { randomBytes } from "node:crypto";
import request from "supertest";
import { createApp } from "../../../app";
import {
  ACCESS_TOKEN_SIGNER,
  CORRECTION_ACCESS,
  CRYPTO_SERVICE,
  INVITATION_REPOSITORY,
  SEVEN_DAYS_IN_MS,
  STUDENT_APPLICATION_CORRECTION_REPOSITORY,
  STUDENT_APPLICATION_VALIDITY,
  STUDENT_REPOSITORY,
  USER_REPOSITORY,
} from "../../../application/tokens";
import { Student } from "../../../domain/identity/entities/student.entity";
import { User } from "../../../domain/identity/entities/user.entity";
import { ApprovalStatus, EducationLevel, SchoolSituation, UserRole } from "../../../domain/identity/enums";
import { UniqueEntityId } from "../../../domain/shared/unique-entity-id";
import { createPrismaClient } from "../../../infrastructure/database/prisma";
import { PrismaInvitationRepository } from "../../../infrastructure/database/repositories/prisma-invitation.repository";
import { PrismaStudentApplicationCorrectionRepository } from "../../../infrastructure/database/repositories/prisma-student-application-correction.repository";
import { PrismaStudentRepository } from "../../../infrastructure/database/repositories/prisma-student.repository";
import { PrismaUserRepository } from "../../../infrastructure/database/repositories/prisma-user.repository";
import { CryptoService } from "../../../infrastructure/security/crypto.service";
import { JwtAccessTokenService } from "../../../infrastructure/security/jwt-access-token.service";
import { AuthController } from "../auth/auth.controller";
import { StudentApplicationsController } from "./student-applications.controller";

describe("GET /student-applications/me", () => {
  const route = "/student-applications/me";
  const password = "Senha-segura-123";
  const crypto = new CryptoService();
  const tokens = new JwtAccessTokenService(randomBytes(32));
  let prisma: ReturnType<typeof createPrismaClient>;
  let app: ReturnType<typeof createApp>;
  let users: PrismaUserRepository;
  let students: PrismaStudentRepository;
  let corrections: PrismaStudentApplicationCorrectionRepository;
  let passwordHash: string;
  let applicant: User;
  let coordinator: User;
  let student: Student;
  let authorization: string;

  beforeAll(async () => {
    const url = process.env.TEST_DATABASE_URL;
    if (!url) throw new Error("TEST_DATABASE_URL não foi configurada");
    prisma = createPrismaClient(url);
    users = new PrismaUserRepository(prisma);
    students = new PrismaStudentRepository(prisma);
    corrections = new PrismaStudentApplicationCorrectionRepository(prisma);
    passwordHash = await crypto.hashPassword(password);
    app = createApp({
      prisma,
      accessTokenVerifier: tokens,
      controllers: [AuthController, StudentApplicationsController],
      services: [
        { id: ACCESS_TOKEN_SIGNER, value: tokens },
        { id: CRYPTO_SERVICE, value: crypto },
        { id: USER_REPOSITORY, value: users },
        { id: STUDENT_REPOSITORY, value: students },
        { id: INVITATION_REPOSITORY, type: PrismaInvitationRepository },
        { id: STUDENT_APPLICATION_CORRECTION_REPOSITORY, value: corrections },
        { id: STUDENT_APPLICATION_VALIDITY, value: SEVEN_DAYS_IN_MS },
        { id: CORRECTION_ACCESS, value: { users, students, corrections } },
      ],
    });
  });

  async function addAccount(email: string, role = UserRole.STUDENT) {
    const user = User.create({ name: "Maria Silva", email, phone: "81999998888", passwordHash, role }, new Date());
    await users.add(user);
    return user;
  }

  async function addApplication(email: string) {
    const user = await addAccount(email);
    const profile = Student.create(
      {
        userId: user.id,
        birthDate: new Date("2007-01-01"),
        educationLevel: EducationLevel.HIGH_SCHOOL_3,
        schoolName: "Escola Estadual",
        schoolSituation: SchoolSituation.STUDYING,
        emergencyContact: { name: "Joana Silva", relationship: "mãe", phone: "81988887777", isGuardian: true },
      },
      new Date(),
    );
    await students.add(profile);
    return { user, profile };
  }

  async function login(user: User) {
    const response = await request(app).post("/auth/login").send({ email: user.email.value, password }).expect(200);
    return "Bearer " + response.body.accessToken;
  }

  beforeEach(async () => {
    coordinator = await addAccount("coordinator@example.com", UserRole.COORDINATOR);
    const application = await addApplication("student@example.com");
    applicant = application.user;
    student = application.profile;
    authorization = await login(applicant);
  });

  afterAll(async () => {
    await prisma?.$disconnect();
  });

  function view() {
    return request(app).get(route).set("Authorization", authorization).expect(200).expect("Cache-Control", "no-store");
  }

  function bearer(user: User) {
    return "Bearer " + tokens.sign({ sub: user.id.toString(), role: user.role });
  }

  async function addCorrection(expiresAt: Date) {
    const correction = {
      id: new UniqueEntityId(),
      studentId: student.id,
      coordinatorId: coordinator.id,
      fields: ["schoolName", "emergencyContact.phone"] as const,
      reason: "Confira a escola e o telefone.",
      createdAt: new Date(Date.now() - 120_000),
      expiresAt,
    };
    await expect(corrections.createForPendingApplication(correction)).resolves.toBe(true);
    return correction;
  }

  it("returns the pending status using the access token issued by email and password login", async () => {
    expect((await view()).body).toEqual({
      approvalStatus: ApprovalStatus.PENDING,
      status: ApprovalStatus.PENDING,
      rejectionReason: null,
      correction: null,
    });
  });

  it("reflects approval without requiring the student to log in again", async () => {
    expect((await view()).body.status).toBe(ApprovalStatus.PENDING);
    student.approve(coordinator.id, new Date());
    await students.save(student);
    expect((await view()).body).toMatchObject({
      approvalStatus: ApprovalStatus.APPROVED,
      status: ApprovalStatus.APPROVED,
    });
  });

  it("returns the rejection reason and ignores an attempt to select another student's application", async () => {
    const other = await addApplication("other@example.com");
    student.reject(coordinator.id, "Documentação inválida.", new Date());
    await students.save(student);
    const response = await view();
    expect(response.body).toEqual({
      approvalStatus: ApprovalStatus.REJECTED,
      status: ApprovalStatus.REJECTED,
      rejectionReason: "Documentação inválida.",
      correction: null,
    });
    const otherSession = await login(other.user);
    const own = await request(app)
      .get(route)
      .query({ studentId: student.id.toString(), userId: student.id.toString() })
      .set("Authorization", otherSession)
      .expect(200);
    expect(own.body).toEqual({
      approvalStatus: ApprovalStatus.PENDING,
      status: ApprovalStatus.PENDING,
      rejectionReason: null,
      correction: null,
    });
    await request(app)
      .get("/student-applications/" + student.id)
      .set("Authorization", otherSession)
      .expect(403);
  });

  it.each([
    [60_000, ApprovalStatus.CORRECTION_REQUESTED],
    [-30_000, "CORRECTION_EXPIRED"],
  ])("returns the correction details with the correct display status (%s)", async (offset, status) => {
    const correction = await addCorrection(new Date(Date.now() + offset));

    expect((await view()).body).toEqual({
      approvalStatus: ApprovalStatus.CORRECTION_REQUESTED,
      status,
      rejectionReason: null,
      correction: {
        fields: correction.fields,
        reason: correction.reason,
        requestedAt: correction.createdAt.toISOString(),
        expiresAt: correction.expiresAt.toISOString(),
        completedAt: null,
      },
    });
    expect((await students.findById(applicant.id))?.approvalStatus).toBe(ApprovalStatus.CORRECTION_REQUESTED);
    const other = await addApplication("other@example.com");
    const result = await request(app).get(route).set("Authorization", bearer(other.user)).expect(200);
    expect(result.body.correction).toBeNull();
  });

  it("returns to pending after a completed correction, even after its original deadline", async () => {
    const correction = await addCorrection(new Date(Date.now() - 30_000));
    const completedAt = new Date(correction.expiresAt.getTime() - 1000);
    await expect(
      corrections.complete({
        request: { ...correction, completedAt: null },
        student,
        changedFields: new Set(correction.fields),
        now: completedAt,
      }),
    ).resolves.toBe(true);
    expect((await view()).body).toMatchObject({
      approvalStatus: ApprovalStatus.PENDING,
      status: ApprovalStatus.PENDING,
      correction: { completedAt: completedAt.toISOString() },
    });
  });

  it("lets a student log in, correct exactly two requested fields and return the application for review", async () => {
    const coordinatorSession = await login(coordinator);
    const applicationRoute = "/student-applications/" + student.id;
    const correctionFields = ["schoolName", "emergencyContact.phone"];
    const reason = "Confira o nome da escola e o telefone do contato.";
    const requested = await request(app)
      .post(applicationRoute + "/request-correction")
      .set("Authorization", coordinatorSession)
      .send({ fields: correctionFields, reason })
      .expect(201);

    // O aluno entra na conta após a solicitação.
    authorization = await login(applicant);
    expect((await view()).body).toMatchObject({
      status: ApprovalStatus.CORRECTION_REQUESTED,
      correction: { fields: correctionFields, reason, completedAt: null },
    });

    const form = await request(app)
      .get("/student-applications/correction/form")
      .set("Authorization", authorization)
      .expect(200);
    expect(form.body).toMatchObject({
      correctionRequestId: requested.body.correctionRequestId,
      fields: correctionFields,
      reason,
    });
    expect(form.body.form).toEqual({
      schoolName: student.schoolName,
      emergencyContact: { phone: student.emergencyContact.phone.value },
    });

    const submit = (changes: object) =>
      request(app)
        .post("/student-applications/correction/submit")
        .set("Authorization", authorization)
        .send({ correctionRequestId: form.body.correctionRequestId, changes });
    const changes = { schoolName: "Escola Estadual Recife", "emergencyContact.phone": "81977776666" };
    await submit({ schoolName: changes.schoolName }).expect(400);
    expect((await view()).body.status).toBe(ApprovalStatus.CORRECTION_REQUESTED);
    await submit(changes).expect(200);

    expect((await view()).body).toMatchObject({
      approvalStatus: ApprovalStatus.PENDING,
      status: ApprovalStatus.PENDING,
      correction: { completedAt: expect.any(String) },
    });
    await request(app).get("/student-applications/correction/form").set("Authorization", authorization).expect(410);
    const reviewed = await request(app).get(applicationRoute).set("Authorization", coordinatorSession).expect(200);
    expect(reviewed.body.student).toMatchObject({
      approvalStatus: ApprovalStatus.PENDING,
      schoolName: changes.schoolName,
      emergencyContact: { ...student.emergencyContact.toJSON(), phone: changes["emergencyContact.phone"] },
    });
  });

  it("rejects absent, invalid and revoked sessions", async () => {
    await request(app).get(route).expect(401);
    await request(app).get(route).set("Authorization", "Bearer invalid").expect(401);
    await request(app).post("/auth/logout").set("Authorization", authorization).expect(204);
    await request(app).get(route).set("Authorization", authorization).expect(401);
  });

  it("rejects expired sessions", async () => {
    const clock = jest.spyOn(Date, "now").mockReturnValue(Date.now() - 16 * 60_000);
    let expired: string;
    try {
      expired = bearer(applicant);
    } finally {
      clock.mockRestore();
    }
    await request(app).get(route).set("Authorization", expired).expect(401);
  });

  it("rejects coordinator and teacher sessions before matching the dynamic studentId route", async () => {
    const teacher = await addAccount("teacher@example.com", UserRole.TEACHER);
    await request(app).get(route).set("Authorization", bearer(coordinator)).expect(403);
    await request(app).get(route).set("Authorization", bearer(teacher)).expect(403);
  });

  it("rechecks the persisted account status for each request", async () => {
    applicant.deactivate(new Date());
    await users.save(applicant);
    await request(app).get(route).set("Authorization", authorization).expect(401);
  });

  it("returns 404 for an authenticated student with no application", async () => {
    const user = await addAccount("no-profile@example.com");
    const token = await login(user);
    const response = await request(app).get(route).set("Authorization", token).expect(404);
    expect(response.body.error.code).toBe("STUDENT_APPLICATION_NOT_FOUND");
  });
});

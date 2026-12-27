import { Student } from "../../../domain/identity/entities/student.entity";
import { User } from "../../../domain/identity/entities/user.entity";
import { ApprovalStatus, EducationLevel, SchoolSituation, UserRole } from "../../../domain/identity/enums";
import { UniqueEntityId } from "../../../domain/shared/unique-entity-id";
import { PrismaStudentApplicationCorrectionRepository } from "../../../infrastructure/database/repositories/prisma-student-application-correction.repository";
import { PrismaStudentRepository } from "../../../infrastructure/database/repositories/prisma-student.repository";
import { PrismaUserRepository } from "../../../infrastructure/database/repositories/prisma-user.repository";
import { expectResponse, type ApiError } from "../../../test/make-request";
import { crypto, prisma, tokens } from "../../../test/integration-api";

describe("GET /student-applications/me", () => {
  const route = "/student-applications/me";
  const password = "Senha-segura-123";
  const users = new PrismaUserRepository(prisma);
  const students = new PrismaStudentRepository(prisma);
  const corrections = new PrismaStudentApplicationCorrectionRepository(prisma);
  let passwordHash: string;
  let applicant: User;
  let coordinator: User;
  let student: Student;
  let authorization: string;

  beforeAll(async () => {
    passwordHash = await crypto.hashPassword(password);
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
    const response = await expectResponse<{ accessToken: string }>(
      { method: "post", path: "/auth/login", body: { email: user.email.value, password } },
      200,
    );
    return "Bearer " + response.body.accessToken;
  }

  beforeEach(async () => {
    coordinator = await addAccount("coordinator@example.com", UserRole.COORDINATOR);
    await prisma.staffProfile.create({ data: { userId: coordinator.id.toString() } });
    const application = await addApplication("student@example.com");
    applicant = application.user;
    student = application.profile;
    authorization = await login(applicant);
  });

  function view() {
    return expectResponse<{ status: string; correction: unknown }>(
      { method: "get", path: route, headers: { Authorization: authorization } },
      200,
      { headers: { "Cache-Control": "no-store" } },
    );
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
    const own = await expectResponse<{ status: string; correction: unknown }>(
      {
        method: "get",
        path: route,
        query: { studentId: student.id.toString(), userId: student.id.toString() },
        headers: { Authorization: otherSession },
      },
      200,
    );
    expect(own.body).toEqual({
      approvalStatus: ApprovalStatus.PENDING,
      status: ApprovalStatus.PENDING,
      rejectionReason: null,
      correction: null,
    });
    await expectResponse(
      { method: "get", path: "/student-applications/" + student.id, headers: { Authorization: otherSession } },
      403,
    );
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
    const result = await expectResponse<{ status: string; correction: unknown }>(
      { method: "get", path: route, headers: { Authorization: bearer(other.user) } },
      200,
    );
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
    const requested = await expectResponse<{ correctionRequestId: string; expiresAt: string }>(
      {
        method: "post",
        path: applicationRoute + "/request-correction",
        headers: { Authorization: coordinatorSession },
        body: { fields: correctionFields, reason },
      },
      201,
    );

    // O aluno entra na conta após a solicitação.
    authorization = await login(applicant);
    expect((await view()).body).toMatchObject({
      status: ApprovalStatus.CORRECTION_REQUESTED,
      correction: { fields: correctionFields, reason, completedAt: null },
    });

    const form = await expectResponse<{ form: unknown; correctionRequestId: string }>(
      { method: "get", path: "/student-applications/correction/form", headers: { Authorization: authorization } },
      200,
    );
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
      ({
        method: "post",
        path: "/student-applications/correction/submit",
        headers: { Authorization: authorization },
        body: { correctionRequestId: form.body.correctionRequestId, changes },
      }) as const;
    const changes = { schoolName: "Escola Estadual Recife", "emergencyContact.phone": "81977776666" };
    await expectResponse(submit({ schoolName: changes.schoolName }), 400);
    expect((await view()).body.status).toBe(ApprovalStatus.CORRECTION_REQUESTED);
    await expectResponse(submit(changes), 200);

    expect((await view()).body).toMatchObject({
      approvalStatus: ApprovalStatus.PENDING,
      status: ApprovalStatus.PENDING,
      correction: { completedAt: expect.any(String) },
    });
    await expectResponse(
      { method: "get", path: "/student-applications/correction/form", headers: { Authorization: authorization } },
      410,
    );
    const reviewed = await expectResponse<{ student: unknown }>(
      { method: "get", path: applicationRoute, headers: { Authorization: coordinatorSession } },
      200,
    );
    expect(reviewed.body.student).toMatchObject({
      approvalStatus: ApprovalStatus.PENDING,
      schoolName: changes.schoolName,
      emergencyContact: { ...student.emergencyContact.toJSON(), phone: changes["emergencyContact.phone"] },
    });
  });

  it("rejects absent, invalid and revoked sessions", async () => {
    await expectResponse({ method: "get", path: route }, 401);
    await expectResponse({ method: "get", path: route, headers: { Authorization: "Bearer invalid" } }, 401);
    await expectResponse({ method: "post", path: "/auth/logout", headers: { Authorization: authorization } }, 204);
    await expectResponse({ method: "get", path: route, headers: { Authorization: authorization } }, 401);
  });

  it("rejects expired sessions", async () => {
    const clock = jest.spyOn(Date, "now").mockReturnValue(Date.now() - 16 * 60_000);
    let expired: string;
    try {
      expired = bearer(applicant);
    } finally {
      clock.mockRestore();
    }
    await expectResponse({ method: "get", path: route, headers: { Authorization: expired } }, 401);
  });

  it("rejects coordinator and teacher sessions before matching the dynamic studentId route", async () => {
    const teacher = await addAccount("teacher@example.com", UserRole.TEACHER);
    await expectResponse({ method: "get", path: route, headers: { Authorization: bearer(coordinator) } }, 403);
    await expectResponse({ method: "get", path: route, headers: { Authorization: bearer(teacher) } }, 403);
  });

  it("rechecks the persisted account status for each request", async () => {
    applicant.deactivate(new Date());
    await users.save(applicant);
    await expectResponse({ method: "get", path: route, headers: { Authorization: authorization } }, 401);
  });

  it("returns 404 for an authenticated student with no application", async () => {
    const user = await addAccount("no-profile@example.com");
    const token = await login(user);
    const response = await expectResponse<ApiError>(
      { method: "get", path: route, headers: { Authorization: token } },
      404,
    );
    expect(response.body.error.code).toBe("STUDENT_APPLICATION_NOT_FOUND");
  });
});

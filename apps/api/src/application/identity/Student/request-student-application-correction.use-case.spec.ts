import { InvalidStatusTransitionError } from "../../../domain/errors/invalid-status-transition.error";
import { InvalidStudentError } from "../../../domain/errors/invalid-student.error";
import { UnauthorizedError } from "../../../domain/errors/unauthorized.error";
import { Student } from "../../../domain/identity/entities/student.entity";
import { User } from "../../../domain/identity/entities/user.entity";
import { ApprovalStatus, EducationLevel, SchoolSituation, UserRole } from "../../../domain/identity/enums";
import { UniqueEntityId } from "../../../domain/shared/unique-entity-id";
import { InMemoryStudentApplicationCorrectionRepository } from "../../../test/repositories/in-memory-student-application-correction.repository";
import { InMemoryStudentRepository } from "../../../test/repositories/in-memory-student.repository";
import { InMemoryUserRepository } from "../../../test/repositories/in-memory-user.repository";
import { RequestStudentApplicationCorrectionUseCase } from "./request-student-application-correction.use-case";

async function setup() {
  const now = new Date("2026-12-09T12:00:00Z");
  const users = new InMemoryUserRepository();
  const students = new InMemoryStudentRepository();
  const corrections = new InMemoryStudentApplicationCorrectionRepository(students);
  const coordinator = User.create(
    {
      role: UserRole.COORDINATOR,
      name: "Maria Silva",
      email: "coordinator@example.com",
      phone: "81999998888",
      passwordHash: "hash",
    },
    now,
  );
  const student = Student.create(
    {
      userId: new UniqueEntityId(),
      birthDate: new Date("2007-01-01"),
      educationLevel: EducationLevel.HIGH_SCHOOL_3,
      schoolName: "Escola Estadual",
      schoolSituation: SchoolSituation.STUDYING,
      emergencyContact: { name: "Joana Silva", relationship: "mãe", phone: "81988887777", isGuardian: true },
    },
    now,
  );
  await users.add(coordinator);
  await students.add(student);

  return {
    useCase: new RequestStudentApplicationCorrectionUseCase(users, students, corrections),
    coordinator,
    student,
    users,
    students,
    corrections,
    now,
    input: {
      coordinatorId: coordinator.id.toString(),
      studentId: student.id.toString(),
      reason: "  Confira o nome e o telefone.  ",
    },
  };
}

describe("RequestStudentApplicationCorrectionUseCase", () => {
  it("stores the trimmed reason, selected fields without generating a token", async () => {
    const { useCase, corrections, students, student, input } = await setup();
    const fields = ["name", "emergencyContact.phone"];
    const result = await useCase.execute({ ...input, fields });

    expect(result).toMatchObject({ approvalStatus: ApprovalStatus.CORRECTION_REQUESTED });
    expect((await students.findById(student.id))?.approvalStatus).toBe(ApprovalStatus.CORRECTION_REQUESTED);
    expect(corrections.items).toHaveLength(1);
    const request = corrections.items[0]!;
    expect(request).toMatchObject({ fields, reason: "Confira o nome e o telefone." });
    expect(request).not.toHaveProperty("tokenHash");
    expect(result).not.toHaveProperty("token");
    expect(result.correctionRequestId).toBe(request.id.toString());
    expect(request.expiresAt.getTime() - request.createdAt.getTime()).toBe(7 * 24 * 60 * 60 * 1000);
  });

  it.each([undefined, null, "", "   ", 42])(
    "rejects an invalid reason (%p) without changing the application",
    async (reason) => {
      const { useCase, input, corrections, students, student } = await setup();
      await expect(useCase.execute({ ...input, fields: ["name"], reason })).rejects.toThrow(InvalidStudentError);
      expect(corrections.items).toHaveLength(0);
      expect((await students.findById(student.id))?.approvalStatus).toBe(ApprovalStatus.PENDING);
    },
  );

  it.each(["email", "password", "emergencyContact", "emergencyContact.email"])(
    "rejects the entire request when %s is selected",
    async (field) => {
      const { useCase, corrections, input } = await setup();

      await expect(useCase.execute({ ...input, fields: ["schoolName", field] })).rejects.toThrow(InvalidStudentError);
      expect(corrections.items).toHaveLength(0);
    },
  );

  it("denies requests from an inactive coordinator", async () => {
    const { useCase, users, coordinator, now, corrections, input } = await setup();
    coordinator.deactivate(now);
    await users.save(coordinator);

    await expect(useCase.execute({ ...input, fields: ["schoolName"] })).rejects.toThrow(UnauthorizedError);
    expect(corrections.items).toHaveLength(0);
  });

  it("fails when the application stops being pending before the request is saved", async () => {
    const { useCase, students, student, coordinator, corrections, input, now } = await setup();
    const findStudent = students.findById.bind(students);
    jest.spyOn(students, "findById").mockImplementationOnce(async (id) => {
      const snapshot = await findStudent(id);
      student.approve(coordinator.id, now);
      await students.save(student);
      return snapshot;
    });

    await expect(useCase.execute({ ...input, fields: ["schoolName"] })).rejects.toThrow(InvalidStatusTransitionError);
    expect(corrections.items).toHaveLength(0);
    expect((await students.findById(student.id))?.approvalStatus).toBe(ApprovalStatus.APPROVED);
  });
});

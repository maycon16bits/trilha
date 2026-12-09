import { InvalidStatusTransitionError } from "../../../domain/errors/invalid-status-transition.error";
import { InvalidStudentError } from "../../../domain/errors/invalid-student.error";
import { StudentApplicationNotFoundError } from "../../../domain/errors/student-application-not-found.error";
import { UnauthorizedError } from "../../../domain/errors/unauthorized.error";
import { Student } from "../../../domain/identity/entities/student.entity";
import { User } from "../../../domain/identity/entities/user.entity";
import { ApprovalStatus, EducationLevel, SchoolSituation, UserRole } from "../../../domain/identity/enums";
import { UniqueEntityId } from "../../../domain/shared/unique-entity-id";
import { InMemoryStudentRepository } from "../../../test/repositories/in-memory-student.repository";
import { InMemoryUserRepository } from "../../../test/repositories/in-memory-user.repository";
import { RejectStudentApplicationUseCase } from "./reject-student-application.use-case";

const submittedAt = new Date("2026-12-08T12:00:00Z");
const decidedAt = new Date("2026-12-09T12:00:00Z");

async function setup(role = UserRole.COORDINATOR) {
  const users = new InMemoryUserRepository();
  const students = new InMemoryStudentRepository();
  const coordinator = User.create(
    { role, email: "reviewer@example.com", name: "Maria Silva", phone: "81999998888", passwordHash: "hash" },
    submittedAt,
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
    submittedAt,
  );

  await users.add(coordinator);
  await students.add(student);

  const input = {
    coordinatorId: coordinator.id.toString(),
    studentId: student.id.toString(),
    reason: "  Os dados apresentados pertencem a outra pessoa.  ",
  };
  return {
    users,
    students,
    coordinator,
    student,
    input,
    useCase: new RejectStudentApplicationUseCase(users, students),
  };
}

describe("RejectStudentApplicationUseCase", () => {
  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(decidedAt);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("persists the rejection reason, coordinator and decision date", async () => {
    const { students, student, input, useCase } = await setup();

    await expect(useCase.execute(input)).resolves.toEqual({
      studentId: input.studentId,
      approvalStatus: ApprovalStatus.REJECTED,
    });

    expect((await students.findById(student.id))?.toJSON()).toMatchObject({
      approvalStatus: ApprovalStatus.REJECTED,
      rejectionReason: input.reason.trim(),
      decidedBy: input.coordinatorId,
      decidedAt,
      updatedAt: decidedAt,
    });
  });

  it.each([UserRole.TEACHER, UserRole.STUDENT])("denies rejection by a %s", async (role) => {
    const { students, student, input, useCase } = await setup(role);

    await expect(useCase.execute(input)).rejects.toThrow(UnauthorizedError);
    expect((await students.findById(student.id))?.approvalStatus).toBe(ApprovalStatus.PENDING);
  });

  it("denies rejection by an inactive coordinator", async () => {
    const { users, students, coordinator, student, input, useCase } = await setup();
    coordinator.deactivate(decidedAt);
    await users.save(coordinator);

    await expect(useCase.execute(input)).rejects.toThrow(UnauthorizedError);
    expect((await students.findById(student.id))?.approvalStatus).toBe(ApprovalStatus.PENDING);
  });

  it("denies rejection when the coordinator account is missing", async () => {
    const { input, useCase } = await setup();

    await expect(useCase.execute({ ...input, coordinatorId: new UniqueEntityId().toString() })).rejects.toThrow(
      UnauthorizedError,
    );
  });

  it("reports a missing student application", async () => {
    const { input, useCase } = await setup();

    await expect(useCase.execute({ ...input, studentId: new UniqueEntityId().toString() })).rejects.toThrow(
      StudentApplicationNotFoundError,
    );
  });

  it("rejects a malformed student ID before querying the student repository", async () => {
    const { students, input, useCase } = await setup();
    const lookup = jest.spyOn(students, "findById");

    await expect(useCase.execute({ ...input, studentId: "invalid-id" })).rejects.toMatchObject({
      code: "BAD_REQUEST",
      statusCode: 400,
    });
    expect(lookup).not.toHaveBeenCalled();
  });

  it.each([undefined, 123, "   "])("rejects an invalid reason of %p", async (reason) => {
    const { students, student, input, useCase } = await setup();

    await expect(useCase.execute({ ...input, reason })).rejects.toThrow(InvalidStudentError);
    expect((await students.findById(student.id))?.toJSON()).toEqual(student.toJSON());
  });

  it("preserves an approved application", async () => {
    const { students, student, coordinator, input, useCase } = await setup();
    student.approve(coordinator.id, submittedAt);
    await students.save(student);

    await expect(useCase.execute(input)).rejects.toThrow(InvalidStatusTransitionError);
    expect((await students.findById(student.id))?.toJSON()).toEqual(student.toJSON());
  });

  it("preserves the original decision when an application is rejected again", async () => {
    const { students, student, input, useCase } = await setup();
    await useCase.execute(input);
    const originalDecision = (await students.findById(student.id))?.toJSON();

    await expect(useCase.execute({ ...input, reason: "Outro motivo" })).rejects.toThrow(InvalidStatusTransitionError);
    expect((await students.findById(student.id))?.toJSON()).toEqual(originalDecision);
  });
});

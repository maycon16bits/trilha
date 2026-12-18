import { Student } from "../../../domain/identity/entities/student.entity";
import { User } from "../../../domain/identity/entities/user.entity";
import { ApprovalStatus, EducationLevel, SchoolSituation, UserRole } from "../../../domain/identity/enums";
import { UniqueEntityId } from "../../../domain/shared/unique-entity-id";
import { InMemoryStudentApplicationCorrectionRepository } from "../../../test/repositories/in-memory-student-application-correction.repository";
import { InMemoryStudentRepository } from "../../../test/repositories/in-memory-student.repository";
import { InMemoryUserRepository } from "../../../test/repositories/in-memory-user.repository";
import { ViewMyStudentApplicationUseCase } from "./view-my-student-application.use-case";

async function setup() {
  const users = new InMemoryUserRepository();
  const students = new InMemoryStudentRepository();
  const corrections = new InMemoryStudentApplicationCorrectionRepository(students, users);
  const useCase = new ViewMyStudentApplicationUseCase(users, students, corrections);
  const now = new Date();

  async function addUser(email: string, role = UserRole.STUDENT) {
    const user = User.create({ name: "Maria Silva", email, role, phone: "81999998888", passwordHash: "unused" }, now);
    await users.add(user);
    return user;
  }

  async function addApplication(email: string) {
    const user = await addUser(email);
    const student = Student.create(
      {
        userId: user.id,
        birthDate: new Date("2007-01-01"),
        educationLevel: EducationLevel.HIGH_SCHOOL_3,
        schoolName: "Escola Estadual",
        schoolSituation: SchoolSituation.STUDYING,
        emergencyContact: { name: "Joana Silva", relationship: "mãe", phone: "81988887777", isGuardian: true },
      },
      now,
    );
    await students.add(student);
    return { user, student };
  }

  const { user, student } = await addApplication("student@example.com");
  const coordinator = await addUser("coordinator@example.com", UserRole.COORDINATOR);
  const input = { userId: user.id.toString() };
  const correction = {
    id: new UniqueEntityId(),
    studentId: student.id,
    coordinatorId: coordinator.id,
    fields: ["schoolName", "emergencyContact.phone"] as const,
    reason: "Confira a escola e o telefone de emergência.",

    createdAt: new Date(now.getTime() - 120_000),
    expiresAt: new Date(now.getTime() + 60_000),
  };
  return {
    users,
    students,
    corrections,
    useCase,
    user,
    student,
    coordinator,
    input,
    correction,
    addUser,
    addApplication,
  };
}

describe("ViewMyStudentApplicationUseCase", () => {
  it("returns only the status of a pending application", async () => {
    const { useCase, input } = await setup();

    await expect(useCase.execute(input)).resolves.toEqual({
      approvalStatus: ApprovalStatus.PENDING,
      status: ApprovalStatus.PENDING,
      rejectionReason: null,
      correction: null,
    });
  });

  it("returns an approved application", async () => {
    const { useCase, input, student, students, coordinator } = await setup();
    student.approve(coordinator.id, new Date());
    await students.save(student);

    await expect(useCase.execute(input)).resolves.toEqual({
      approvalStatus: ApprovalStatus.APPROVED,
      status: ApprovalStatus.APPROVED,
      rejectionReason: null,
      correction: null,
    });
  });

  it("returns the rejection reason only to the owner of that application", async () => {
    const { useCase, input, student, students, coordinator, addApplication } = await setup();
    const other = await addApplication("other@example.com");
    const reason = "A documentação não pertence ao candidato.";
    student.reject(coordinator.id, reason, new Date());
    await students.save(student);

    await expect(useCase.execute(input)).resolves.toEqual({
      approvalStatus: ApprovalStatus.REJECTED,
      status: ApprovalStatus.REJECTED,
      rejectionReason: reason,
      correction: null,
    });
    await expect(useCase.execute({ userId: other.user.id.toString() })).resolves.toMatchObject({
      approvalStatus: ApprovalStatus.PENDING,
      rejectionReason: null,
    });
  });

  it("returns correction fields, reason and deadline without exposing the correction token", async () => {
    const { useCase, input, corrections, correction, addApplication } = await setup();
    const other = await addApplication("other@example.com");
    await corrections.createForPendingApplication(correction);

    await expect(useCase.execute(input)).resolves.toEqual({
      approvalStatus: ApprovalStatus.CORRECTION_REQUESTED,
      status: ApprovalStatus.CORRECTION_REQUESTED,
      rejectionReason: null,
      correction: {
        fields: correction.fields,
        reason: correction.reason,
        requestedAt: correction.createdAt,
        expiresAt: correction.expiresAt,
        completedAt: null,
      },
    });
    await expect(useCase.execute({ userId: other.user.id.toString() })).resolves.toMatchObject({ correction: null });
  });

  it("displays expiration without changing the persisted approval status", async () => {
    const { useCase, input, corrections, correction, students, student } = await setup();
    await corrections.createForPendingApplication({ ...correction, expiresAt: new Date(Date.now() - 1) });

    await expect(useCase.execute(input)).resolves.toMatchObject({
      approvalStatus: ApprovalStatus.CORRECTION_REQUESTED,
      status: "CORRECTION_EXPIRED",
    });
    expect((await students.findById(student.id))?.approvalStatus).toBe(ApprovalStatus.CORRECTION_REQUESTED);
  });

  it("does not show a completed correction as a new pending correction after its deadline", async () => {
    const { useCase, input, student, corrections, correction } = await setup();
    const expiresAt = new Date(Date.now() - 30_000);
    const request = { ...correction, expiresAt, completedAt: null };
    const completedAt = new Date(expiresAt.getTime() - 1000);
    await corrections.createForPendingApplication(request);
    await corrections.complete({ request, student, changedFields: new Set(request.fields), now: completedAt });

    await expect(useCase.execute(input)).resolves.toMatchObject({
      approvalStatus: ApprovalStatus.PENDING,
      status: ApprovalStatus.PENDING,
      correction: { completedAt },
    });
  });

  it.each([UserRole.COORDINATOR, UserRole.TEACHER])("denies a persisted %s account", async (role) => {
    const { useCase, addUser } = await setup();
    const user = await addUser("actor@example.com", role);
    await expect(useCase.execute({ userId: user.id.toString() })).rejects.toMatchObject({ statusCode: 401 });
  });

  it("denies an inactive student account", async () => {
    const { useCase, user, users, input } = await setup();
    user.deactivate(new Date());
    await users.save(user);
    await expect(useCase.execute(input)).rejects.toMatchObject({ statusCode: 401 });
  });

  it("denies an unknown account", async () => {
    const { useCase } = await setup();
    await expect(useCase.execute({ userId: new UniqueEntityId().toString() })).rejects.toMatchObject({
      statusCode: 401,
    });
  });

  it("returns not found for an active student without an application", async () => {
    const { useCase, addUser } = await setup();
    const user = await addUser("no-profile@example.com");
    await expect(useCase.execute({ userId: user.id.toString() })).rejects.toMatchObject({ statusCode: 404 });
  });
});

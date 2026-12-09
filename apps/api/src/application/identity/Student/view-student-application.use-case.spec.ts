import { Invitation } from "../../../domain/identity/entities/invitation.entity";
import { Student } from "../../../domain/identity/entities/student.entity";
import { User } from "../../../domain/identity/entities/user.entity";
import {
  ApprovalStatus,
  EducationLevel,
  SchoolSituation,
  SchoolType,
  UserRole,
  UserStatus,
} from "../../../domain/identity/enums";
import { UniqueEntityId } from "../../../domain/shared/unique-entity-id";
import { InMemoryInvitationRepository } from "../../../test/repositories/in-memory-invitation.repository";
import { InMemoryStudentRegistrationRepository } from "../../../test/repositories/in-memory-student-registration.repository";
import { InMemoryUserRepository } from "../../../test/repositories/in-memory-user.repository";
import { ViewStudentApplicationUseCase } from "./view-student-application.use-case";

const now = new Date("2026-12-08T12:00:00Z");
const birthDate = new Date("2007-01-01");
const emergencyContact = { name: "Joana Silva", relationship: "mãe", phone: "81988887777", isGuardian: true };

function createUser(role: UserRole, email: string, name = "Maria Silva") {
  return User.create({ role, email, name, phone: "81999998888", passwordHash: "password-hash" }, now);
}

async function setup() {
  const users = new InMemoryUserRepository();
  const invitations = new InMemoryInvitationRepository();
  const students = new InMemoryStudentRegistrationRepository(users, invitations);
  const useCase = new ViewStudentApplicationUseCase(users, students);
  const coordinator = createUser(UserRole.COORDINATOR, "coordinator@example.com");
  const applicant = createUser(UserRole.STUDENT, "student@example.com");
  const student = Student.create(
    {
      userId: applicant.id,
      birthDate,
      educationLevel: EducationLevel.HIGH_SCHOOL_3,
      schoolName: "Escola Estadual",
      schoolSituation: SchoolSituation.STUDYING,
      schoolType: SchoolType.PUBLIC,
      emergencyContact,
    },
    now,
  );
  const invitation = Invitation.create(
    {
      role: UserRole.STUDENT,
      email: applicant.email,
      phone: applicant.phone,
      tokenHash: "a".repeat(64),
      invitedBy: coordinator.id,
      expiresAt: new Date("2026-12-09T12:00:00Z"),
    },
    now,
  );

  await users.add(coordinator);
  await invitations.add(invitation);
  invitation.accept(applicant.id, now);
  await students.save(applicant, student, invitation);

  const input = { coordinatorId: coordinator.id.toString(), studentId: applicant.id.toString() };
  return { users, students, useCase, coordinator, input };
}

describe("ViewStudentApplicationUseCase", () => {
  it("returns the submitted application to an active coordinator", async () => {
    const { useCase, input } = await setup();

    const result = await useCase.execute(input);

    expect(result.user).toEqual({
      id: input.studentId,
      name: "Maria Silva",
      email: "student@example.com",
      phone: "81999998888",
      role: UserRole.STUDENT,
      status: UserStatus.ACTIVE,
      createdAt: now,
      updatedAt: now,
    });
    expect(result.student).toMatchObject({
      id: input.studentId,
      birthDate,
      educationLevel: EducationLevel.HIGH_SCHOOL_3,
      schoolName: "Escola Estadual",
      schoolSituation: SchoolSituation.STUDYING,
      schoolType: SchoolType.PUBLIC,
      emergencyContact,
      approvalStatus: ApprovalStatus.PENDING,
      decidedAt: null,
      rejectionReason: null,
      createdAt: now,
      updatedAt: now,
    });
    expect(result.user).not.toHaveProperty("passwordHash");
  });

  it.each([UserRole.TEACHER, UserRole.STUDENT])("denies access to a %s", async (role) => {
    const { users, students, useCase, input } = await setup();
    const actor = createUser(role, "actor@example.com");
    await users.add(actor);
    const lookup = jest.spyOn(students, "findById");

    await expect(useCase.execute({ ...input, coordinatorId: actor.id.toString() })).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    });
    expect(lookup).not.toHaveBeenCalled();
  });

  it("denies access to an inactive coordinator", async () => {
    const { users, useCase, coordinator, input } = await setup();
    coordinator.deactivate(now);
    await users.save(coordinator);

    await expect(useCase.execute(input)).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });

  it("rejects a malformed coordinator ID before querying the repository", async () => {
    const { users, useCase, input } = await setup();
    const lookup = jest.spyOn(users, "findById");

    await expect(useCase.execute({ ...input, coordinatorId: "invalid-id" })).rejects.toMatchObject({
      code: "BAD_REQUEST",
      statusCode: 400,
    });
    expect(lookup).not.toHaveBeenCalled();
  });

  it("denies access when the coordinator account is missing", async () => {
    const { useCase, input } = await setup();

    await expect(useCase.execute({ ...input, coordinatorId: new UniqueEntityId().toString() })).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    });
  });

  it("reports a missing application when the student profile is absent", async () => {
    const { users, useCase, input } = await setup();
    const user = createUser(UserRole.STUDENT, "without-profile@example.com");
    await users.add(user);

    await expect(useCase.execute({ ...input, studentId: user.id.toString() })).rejects.toMatchObject({
      code: "STUDENT_APPLICATION_NOT_FOUND",
      statusCode: 404,
    });
  });

  it("reports a missing application when the account is absent", async () => {
    const { useCase, input } = await setup();

    await expect(useCase.execute({ ...input, studentId: new UniqueEntityId().toString() })).rejects.toMatchObject({
      code: "STUDENT_APPLICATION_NOT_FOUND",
      statusCode: 404,
    });
  });
});

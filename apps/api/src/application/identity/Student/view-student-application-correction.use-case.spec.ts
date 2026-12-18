import { Student } from "../../../domain/identity/entities/student.entity";
import { User } from "../../../domain/identity/entities/user.entity";
import { ApprovalStatus, EducationLevel, SchoolSituation, SchoolType, UserRole } from "../../../domain/identity/enums";
import { UniqueEntityId } from "../../../domain/shared/unique-entity-id";
import { InMemoryStudentApplicationCorrectionRepository } from "../../../test/repositories/in-memory-student-application-correction.repository";
import { InMemoryStudentRepository } from "../../../test/repositories/in-memory-student.repository";
import { InMemoryUserRepository } from "../../../test/repositories/in-memory-user.repository";
import { StudentApplicationCorrectionUnavailableError } from "./student-application-correction";
import { ViewStudentApplicationCorrectionUseCase } from "./view-student-application-correction.use-case";

async function setup() {
  const fields = ["name", "emergencyContact.phone"] as const;
  const users = new InMemoryUserRepository();
  const students = new InMemoryStudentRepository();
  const corrections = new InMemoryStudentApplicationCorrectionRepository(students, users);
  const access = { users, students, corrections };
  const now = new Date();
  const user = User.create(
    {
      name: "Maria Silva",
      email: "student@example.com",
      passwordHash: "secret",
      role: UserRole.STUDENT,
      phone: "81999998888",
    },
    now,
  );
  const student = Student.create(
    {
      userId: user.id,
      birthDate: new Date("2007-01-01"),
      educationLevel: EducationLevel.HIGH_SCHOOL_3,
      schoolName: "Escola Estadual",
      schoolSituation: SchoolSituation.STUDYING,
      schoolType: SchoolType.PUBLIC,
      emergencyContact: { name: "Joana Silva", relationship: "mãe", phone: "81988887777", isGuardian: true },
    },
    now,
  );
  await users.add(user);
  await students.add(student);
  const userId = user.id.toString();
  const requestId = new UniqueEntityId();
  const expiresAt = new Date(now.getTime() + 60_000);
  await corrections.createForPendingApplication({
    id: requestId,
    studentId: user.id,
    coordinatorId: new UniqueEntityId(),
    fields,
    reason: "Confira os dados informados.",
    createdAt: now,
    expiresAt,
  });
  return {
    users,
    view: new ViewStudentApplicationCorrectionUseCase(access),
    students,
    corrections,
    user,
    student,
    userId,
    requestId,
    now,
    expiresAt,
    fields,
  };
}

describe("ViewStudentApplicationCorrectionUseCase", () => {
  it("rejects an inactive student account", async () => {
    const { users, user, userId, view } = await setup();
    user.deactivate(new Date());
    await users.save(user);
    await expect(view.execute({ userId })).rejects.toMatchObject({ statusCode: 401 });
  });

  it("returns the previous form values and allowed fields without completing the request", async () => {
    const { view, userId, student, user, fields, expiresAt, requestId, now } = await setup();
    const expected = {
      correctionRequestId: requestId.toString(),
      requestedAt: now,
      reason: "Confira os dados informados.",
      fields,
      expiresAt,
      form: {
        name: user.name,
        emergencyContact: { phone: student.emergencyContact.phone.value },
      },
    };
    await expect(view.execute({ userId })).resolves.toEqual(expected);
    await expect(view.execute({ userId })).resolves.toEqual(expected);
  });

  it("rejects an unknown student account", async () => {
    const { view } = await setup();
    await expect(view.execute({ userId: new UniqueEntityId().toString() })).rejects.toMatchObject({ statusCode: 401 });
  });

  it("does not return another student's request", async () => {
    const { view, users } = await setup();
    const other = User.create(
      {
        name: "Outro Aluno",
        email: "other@example.com",
        passwordHash: "hash",
        role: UserRole.STUDENT,
        phone: "81999998888",
      },
      new Date(),
    );
    await users.add(other);
    await expect(view.execute({ userId: other.id.toString() })).rejects.toThrow(
      StudentApplicationCorrectionUnavailableError,
    );
  });

  it("rejects an open request when the application is pending", async () => {
    const { view, userId, corrections, students, student } = await setup();
    await students.save(student);

    await expect(students.findById(student.id)).resolves.toMatchObject({ approvalStatus: ApprovalStatus.PENDING });
    await expect(corrections.findLatestOpenByStudentId(userId)).resolves.toMatchObject({ completedAt: null });
    await expect(view.execute({ userId })).rejects.toThrow(StudentApplicationCorrectionUnavailableError);
  });

  it("rejects the request at expiration", async () => {
    const { view, userId, expiresAt } = await setup();
    const clock = jest.spyOn(Date, "now").mockReturnValue(expiresAt.getTime());
    try {
      await expect(view.execute({ userId })).rejects.toThrow(StudentApplicationCorrectionUnavailableError);
    } finally {
      clock.mockRestore();
    }
  });

  it("rejects a completed request", async () => {
    const { view, userId, corrections, student, fields } = await setup();
    const request = await corrections.findLatestOpenByStudentId(userId);
    if (!request) throw new Error("Expected a stored correction request");

    await expect(
      corrections.complete({ request, student, changedFields: new Set(fields), now: request.createdAt }),
    ).resolves.toBe(true);
    await expect(view.execute({ userId })).rejects.toThrow(StudentApplicationCorrectionUnavailableError);
  });
});

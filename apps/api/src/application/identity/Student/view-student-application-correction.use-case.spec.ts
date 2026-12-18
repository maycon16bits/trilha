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
  const access = { users, students, corrections, tokens: { hashToken: (token: string) => `hash:${token}` } };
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
  const token = "correction";
  const tokenHash = access.tokens.hashToken(token);
  const expiresAt = new Date(now.getTime() + 60_000);
  await corrections.createForPendingApplication({
    id: new UniqueEntityId(),
    studentId: user.id,
    coordinatorId: new UniqueEntityId(),
    fields,
    reason: "Confira os dados informados.",
    tokenHash,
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
    token,
    tokenHash,
    expiresAt,
    fields,
  };
}

describe("ViewStudentApplicationCorrectionUseCase", () => {
  it("rejects a valid correction token after account deactivation", async () => {
    const { users, user, token, view } = await setup();
    user.deactivate(new Date());
    await users.save(user);
    await expect(view.execute({ token })).rejects.toThrow(StudentApplicationCorrectionUnavailableError);
  });

  it("returns the previous form values and allowed fields without consuming the token", async () => {
    const { view, token, student, user, fields, expiresAt } = await setup();
    const expected = {
      fields,
      expiresAt,
      form: {
        name: user.name,
        emergencyContact: { phone: student.emergencyContact.phone.value },
      },
    };
    await expect(view.execute({ token })).resolves.toEqual(expected);
    await expect(view.execute({ token })).resolves.toEqual(expected);
  });

  it("rejects an unknown token", async () => {
    const { view } = await setup();
    await expect(view.execute({ token: "unknown" })).rejects.toThrow(StudentApplicationCorrectionUnavailableError);
  });

  it.each(["", " \t "])("rejects a blank token (%j)", async (token) => {
    const { view } = await setup();
    await expect(view.execute({ token })).rejects.toThrow(StudentApplicationCorrectionUnavailableError);
  });

  it("rejects an open token when the application is pending", async () => {
    const { view, token, corrections, tokenHash, students, student } = await setup();
    await students.save(student);

    await expect(students.findById(student.id)).resolves.toMatchObject({ approvalStatus: ApprovalStatus.PENDING });
    await expect(corrections.findByTokenHash(tokenHash)).resolves.toMatchObject({ completedAt: null });
    await expect(view.execute({ token })).rejects.toThrow(StudentApplicationCorrectionUnavailableError);
  });

  it("rejects the token at expiration", async () => {
    const { view, token, expiresAt } = await setup();
    const clock = jest.spyOn(Date, "now").mockReturnValue(expiresAt.getTime());
    try {
      await expect(view.execute({ token })).rejects.toThrow(StudentApplicationCorrectionUnavailableError);
    } finally {
      clock.mockRestore();
    }
  });

  it("rejects a consumed token", async () => {
    const { view, token, tokenHash, corrections, student, fields } = await setup();
    const request = await corrections.findByTokenHash(tokenHash);
    if (!request) throw new Error("Expected a stored correction request");

    await expect(
      corrections.complete({ request, student, changedFields: new Set(fields), now: request.createdAt }),
    ).resolves.toBe(true);
    await expect(view.execute({ token })).rejects.toThrow(StudentApplicationCorrectionUnavailableError);
  });
});

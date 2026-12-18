import { Student } from "../../../domain/identity/entities/student.entity";
import { User } from "../../../domain/identity/entities/user.entity";
import { ApprovalStatus, EducationLevel, SchoolSituation, SchoolType, UserRole } from "../../../domain/identity/enums";
import { UniqueEntityId } from "../../../domain/shared/unique-entity-id";
import { InMemoryStudentApplicationCorrectionRepository } from "../../../test/repositories/in-memory-student-application-correction.repository";
import { InMemoryStudentRepository } from "../../../test/repositories/in-memory-student.repository";
import { InMemoryUserRepository } from "../../../test/repositories/in-memory-user.repository";
import { STUDENT_APPLICATION_CORRECTION_FIELDS } from "./request-student-application-correction.use-case";
import { StudentApplicationCorrectionUnavailableError } from "./student-application-correction";
import { SubmitStudentApplicationCorrectionUseCase } from "./submit-student-application-correction.use-case";

async function setup(
  fields: readonly (typeof STUDENT_APPLICATION_CORRECTION_FIELDS)[number][] = ["name", "emergencyContact.phone"],
) {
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
    submit: new SubmitStudentApplicationCorrectionUseCase(access),
    users,
    students,
    corrections,
    user,
    student,
    token,
    tokenHash,
    expiresAt,
  };
}

describe("SubmitStudentApplicationCorrectionUseCase", () => {
  it("rejects a valid correction token after account deactivation", async () => {
    const { users, user, token, submit } = await setup();
    user.deactivate(new Date());
    await users.save(user);
    await expect(submit.execute({ token, changes: {} })).rejects.toThrow(StudentApplicationCorrectionUnavailableError);
  });

  it("updates allowed fields across records, keeps other fields and consumes the token", async () => {
    const { submit, users, students, corrections, user, student, token, tokenHash } = await setup();
    const input = { token, changes: { name: " Ana   Silva ", "emergencyContact.phone": "81977776666" } };
    await expect(submit.execute(input)).resolves.toEqual({
      studentId: user.id.toString(),
      approvalStatus: ApprovalStatus.PENDING,
    });

    expect((await users.findById(user.id))?.toJSON()).toMatchObject({
      name: "Ana Silva",
      email: user.email.value,
      status: user.status,
    });
    const corrected = await students.findById(user.id);
    expect(corrected?.approvalStatus).toBe(ApprovalStatus.PENDING);
    expect(corrected?.emergencyContact.id).toEqual(student.emergencyContact.id);
    expect(corrected?.emergencyContact.toJSON()).toEqual({
      ...student.emergencyContact.toJSON(),
      phone: "81977776666",
    });
    expect(corrected?.schoolName).toBe(student.schoolName);
    await expect(corrections.findByTokenHash(tokenHash)).resolves.toMatchObject({ completedAt: expect.any(Date) });
    await expect(submit.execute(input)).rejects.toThrow(StudentApplicationCorrectionUnavailableError);
  });

  it("rejects the token at expiration", async () => {
    const { submit, token, expiresAt } = await setup();
    const clock = jest.spyOn(Date, "now").mockReturnValue(expiresAt.getTime());
    try {
      await expect(submit.execute({ token, changes: { name: "Ana Silva" } })).rejects.toThrow(
        StudentApplicationCorrectionUnavailableError,
      );
    } finally {
      clock.mockRestore();
    }
  });

  it("rejects the entire patch if a nested field was not allowed", async () => {
    const { submit, token, users, user, corrections, tokenHash } = await setup();
    await expect(
      submit.execute({ token, changes: { name: "Ana Silva", "emergencyContact.name": "Another Name" } }),
    ).rejects.toMatchObject({ code: "INVALID_STUDENT" });
    expect((await users.findById(user.id))?.name).toBe(user.name);
    await expect(corrections.findByTokenHash(tokenHash)).resolves.toMatchObject({ completedAt: null });
  });

  it.each([
    { name: "Ana" },
    { birthDate: "2007-02-30" },
    { birthDate: "2999-01-01" },
    { educationLevel: "UNKNOWN" },
    { schoolSituation: "UNKNOWN" },
    { schoolType: "UNKNOWN" },
    { "emergencyContact.isGuardian": "false" },
  ])("rejects invalid corrections %j and keeps the token available", async (changes) => {
    const [field] = Object.keys(changes) as (typeof STUDENT_APPLICATION_CORRECTION_FIELDS)[number][];
    const { submit, corrections, tokenHash, token } = await setup([field!]);
    await expect(submit.execute({ token, changes })).rejects.toThrow();
    await expect(corrections.findByTokenHash(tokenHash)).resolves.toMatchObject({ completedAt: null });
  });

  it("reports missing fields and accepts a complete retry with the same token", async () => {
    const { submit, corrections, tokenHash, token, student, students } = await setup();
    await expect(submit.execute({ token, changes: {} })).rejects.toMatchObject({
      code: "INVALID_STUDENT",
      details: { missingFields: ["name", "emergencyContact.phone"] },
    });
    await expect(submit.execute({ token, changes: { name: "Maria Silva" } })).rejects.toMatchObject({
      code: "INVALID_STUDENT",
      details: { missingFields: ["emergencyContact.phone"] },
    });
    await expect(corrections.findByTokenHash(tokenHash)).resolves.toMatchObject({ completedAt: null });
    expect((await students.findById(student.id))?.approvalStatus).toBe(ApprovalStatus.CORRECTION_REQUESTED);
    await expect(
      submit.execute({ token, changes: { name: "Maria Silva", "emergencyContact.phone": "81977776666" } }),
    ).resolves.toMatchObject({ approvalStatus: ApprovalStatus.PENDING });
    await expect(corrections.findByTokenHash(tokenHash)).resolves.toMatchObject({ completedAt: expect.any(Date) });
  });

  it("accepts supported enum values, an absent school type and an explicit false guardian flag", async () => {
    const { submit, token, students, student } = await setup(STUDENT_APPLICATION_CORRECTION_FIELDS);
    await submit.execute({
      token,
      changes: {
        name: "Maria Silva",
        birthDate: "2008-02-29",
        educationLevel: EducationLevel.HIGH_SCHOOL_COMPLETED,
        schoolSituation: SchoolSituation.FINISHED,
        schoolType: null,
        schoolName: " Outra Escola ",
        "emergencyContact.name": "Paula Silva",
        "emergencyContact.relationship": "tia",
        "emergencyContact.phone": "81988887777",
        "emergencyContact.isGuardian": false,
      },
    });
    const corrected = await students.findById(student.id);
    expect(corrected?.toJSON()).toMatchObject({
      birthDate: new Date("2008-02-29"),
      educationLevel: EducationLevel.HIGH_SCHOOL_COMPLETED,
      schoolSituation: SchoolSituation.FINISHED,
      schoolType: null,
      schoolName: "Outra Escola",
      emergencyContact: { name: "Paula Silva", relationship: "tia", isGuardian: false },
    });
  });
});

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
import { ViewStudentApplicationCorrectionUseCase } from "./view-student-application-correction.use-case";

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
    tokenHash,
    createdAt: now,
    expiresAt,
  });
  return {
    view: new ViewStudentApplicationCorrectionUseCase(access),
    submit: new SubmitStudentApplicationCorrectionUseCase(access),
    users,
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
  it("returns the previous form values and allowed fields without consuming the token", async () => {
    const { view, token, student, user, fields, expiresAt } = await setup();
    const expected = {
      fields,
      expiresAt,
      form: {
        name: user.name,
        birthDate: "2007-01-01",
        educationLevel: student.educationLevel,
        schoolName: student.schoolName,
        schoolSituation: student.schoolSituation,
        schoolType: student.schoolType,
        emergencyContact: student.emergencyContact.toJSON(),
      },
    };
    await expect(view.execute({ token })).resolves.toEqual(expected);
    await expect(view.execute({ token })).resolves.toEqual(expected);
  });

  it("rejects an unknown token", async () => {
    const { view } = await setup();
    await expect(view.execute({ token: "unknown" })).rejects.toThrow(StudentApplicationCorrectionUnavailableError);
  });

  it("rejects the token at expiration", async () => {
    const { view, submit, token, expiresAt } = await setup();
    const clock = jest.spyOn(Date, "now").mockReturnValue(expiresAt.getTime());
    try {
      await expect(view.execute({ token })).rejects.toThrow(StudentApplicationCorrectionUnavailableError);
      await expect(submit.execute({ token, changes: { name: "Ana Silva" } })).rejects.toThrow(
        StudentApplicationCorrectionUnavailableError,
      );
    } finally {
      clock.mockRestore();
    }
  });
});

describe("SubmitStudentApplicationCorrectionUseCase", () => {
  it("updates allowed fields across records, keeps other fields and consumes the token", async () => {
    const { view, submit, users, students, corrections, user, student, token, tokenHash } = await setup();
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
    await expect(view.execute({ token })).rejects.toThrow(StudentApplicationCorrectionUnavailableError);
    await expect(submit.execute(input)).rejects.toThrow(StudentApplicationCorrectionUnavailableError);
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
    {},
  ])("rejects invalid corrections %j and keeps the token available", async (changes) => {
    const { submit, view, token } = await setup(STUDENT_APPLICATION_CORRECTION_FIELDS);
    await expect(submit.execute({ token, changes })).rejects.toThrow();
    await expect(view.execute({ token })).resolves.toBeDefined();
  });

  it("accepts supported enum values, an absent school type and an explicit false guardian flag", async () => {
    const { submit, token, students, student } = await setup(STUDENT_APPLICATION_CORRECTION_FIELDS);
    await submit.execute({
      token,
      changes: {
        birthDate: "2008-02-29",
        educationLevel: EducationLevel.HIGH_SCHOOL_COMPLETED,
        schoolSituation: SchoolSituation.FINISHED,
        schoolType: null,
        schoolName: " Outra Escola ",
        "emergencyContact.name": "Paula Silva",
        "emergencyContact.relationship": "tia",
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

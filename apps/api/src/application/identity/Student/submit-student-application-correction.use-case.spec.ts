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
  const correctionRequestId = new UniqueEntityId().toString();
  const identity = { userId, correctionRequestId };
  const expiresAt = new Date(now.getTime() + 60_000);
  await corrections.createForPendingApplication({
    id: new UniqueEntityId(correctionRequestId),
    studentId: user.id,
    coordinatorId: new UniqueEntityId(),
    fields,
    reason: "Confira os dados informados.",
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
    identity,
    expiresAt,
  };
}

describe("SubmitStudentApplicationCorrectionUseCase", () => {
  it("rejects an inactive student account", async () => {
    const { users, user, identity, submit } = await setup();
    user.deactivate(new Date());
    await users.save(user);
    await expect(submit.execute({ ...identity, changes: {} })).rejects.toMatchObject({ statusCode: 401 });
  });

  it("updates allowed fields across records, keeps other fields and completes the request", async () => {
    const { submit, users, students, corrections, user, student, identity } = await setup();
    const input = { ...identity, changes: { name: " Ana   Silva ", "emergencyContact.phone": "81977776666" } };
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
    await expect(corrections.findLatestByStudentId(identity.userId)).resolves.toMatchObject({
      completedAt: expect.any(Date),
    });
    await expect(submit.execute(input)).rejects.toThrow(StudentApplicationCorrectionUnavailableError);
  });

  it("rejects the request at expiration", async () => {
    const { submit, identity, expiresAt } = await setup();
    const clock = jest.spyOn(Date, "now").mockReturnValue(expiresAt.getTime());
    try {
      await expect(submit.execute({ ...identity, changes: { name: "Ana Silva" } })).rejects.toThrow(
        StudentApplicationCorrectionUnavailableError,
      );
    } finally {
      clock.mockRestore();
    }
  });

  it("rejects the entire patch if a nested field was not allowed", async () => {
    const { submit, identity, users, user, corrections } = await setup();
    await expect(
      submit.execute({ ...identity, changes: { name: "Ana Silva", "emergencyContact.name": "Another Name" } }),
    ).rejects.toMatchObject({ code: "INVALID_STUDENT" });
    expect((await users.findById(user.id))?.name).toBe(user.name);
    await expect(corrections.findLatestByStudentId(identity.userId)).resolves.toMatchObject({ completedAt: null });
  });

  it.each([
    { name: "Ana" },
    { birthDate: "2007-02-30" },
    { birthDate: "2999-01-01" },
    { educationLevel: "UNKNOWN" },
    { schoolSituation: "UNKNOWN" },
    { schoolType: "UNKNOWN" },
    { "emergencyContact.isGuardian": "false" },
  ])("rejects invalid corrections %j and keeps the request open", async (changes) => {
    const [field] = Object.keys(changes) as (typeof STUDENT_APPLICATION_CORRECTION_FIELDS)[number][];
    const { submit, corrections, identity } = await setup([field!]);
    await expect(submit.execute({ ...identity, changes })).rejects.toThrow();
    await expect(corrections.findLatestByStudentId(identity.userId)).resolves.toMatchObject({ completedAt: null });
  });

  it("reports missing fields and accepts a complete retry with the same request", async () => {
    const { submit, corrections, identity, student, students } = await setup();
    await expect(submit.execute({ ...identity, changes: {} })).rejects.toMatchObject({
      code: "INVALID_STUDENT",
      details: { missingFields: ["name", "emergencyContact.phone"] },
    });
    await expect(submit.execute({ ...identity, changes: { name: "Maria Silva" } })).rejects.toMatchObject({
      code: "INVALID_STUDENT",
      details: { missingFields: ["emergencyContact.phone"] },
    });
    await expect(corrections.findLatestByStudentId(identity.userId)).resolves.toMatchObject({ completedAt: null });
    expect((await students.findById(student.id))?.approvalStatus).toBe(ApprovalStatus.CORRECTION_REQUESTED);
    await expect(
      submit.execute({ ...identity, changes: { name: "Maria Silva", "emergencyContact.phone": "81977776666" } }),
    ).resolves.toMatchObject({ approvalStatus: ApprovalStatus.PENDING });
    await expect(corrections.findLatestByStudentId(identity.userId)).resolves.toMatchObject({
      completedAt: expect.any(Date),
    });
  });

  it("rejects an obsolete or foreign correction request identifier without completing the current request", async () => {
    const { submit, identity, corrections } = await setup();
    await expect(
      submit.execute({
        ...identity,
        correctionRequestId: new UniqueEntityId().toString(),
        changes: { name: "Ana Silva", "emergencyContact.phone": "81977776666" },
      }),
    ).rejects.toMatchObject({ code: "STALE_CORRECTION_REQUEST" });
    await expect(corrections.findLatestByStudentId(identity.userId)).resolves.toMatchObject({ completedAt: null });
  });

  it("requires the correction request identifier", async () => {
    const { submit, identity } = await setup();
    await expect(submit.execute({ ...identity, correctionRequestId: undefined, changes: {} })).rejects.toMatchObject({
      statusCode: 400,
    });
  });

  it("rejects an old form even when the student has a new request for the same fields", async () => {
    const { submit, identity, corrections } = await setup();
    const first = await corrections.findLatestOpenByStudentId(identity.userId);
    if (!first) throw new Error("Expected an open correction request");
    const changes = { name: "Ana Silva", "emergencyContact.phone": "81977776666" };
    await submit.execute({ ...identity, changes });

    const nextId = new UniqueEntityId();
    await expect(
      corrections.createForPendingApplication({
        ...first,
        id: nextId,
        createdAt: new Date(),
        expiresAt: new Date(Date.now() + 60_000),
      }),
    ).resolves.toBe(true);
    await expect(submit.execute({ ...identity, changes })).rejects.toMatchObject({ code: "STALE_CORRECTION_REQUEST" });
    await expect(
      submit.execute({ ...identity, correctionRequestId: nextId.toString(), changes }),
    ).resolves.toMatchObject({
      approvalStatus: ApprovalStatus.PENDING,
    });
  });

  it("accepts only one concurrent submission for the same request", async () => {
    const { submit, identity, users, user, students } = await setup();
    const results = await Promise.allSettled([
      submit.execute({ ...identity, changes: { name: "Ana Silva", "emergencyContact.phone": "81977776666" } }),
      submit.execute({ ...identity, changes: { name: "Paula Silva", "emergencyContact.phone": "81977776666" } }),
    ]);
    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect((await users.findById(user.id))?.name).toBe(
      results[0]?.status === "fulfilled" ? "Ana Silva" : "Paula Silva",
    );
    expect((await students.findById(user.id))?.approvalStatus).toBe(ApprovalStatus.PENDING);
  });

  it("accepts supported enum values, an absent school type and an explicit false guardian flag", async () => {
    const { submit, identity, students, student } = await setup(STUDENT_APPLICATION_CORRECTION_FIELDS);
    await submit.execute({
      ...identity,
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

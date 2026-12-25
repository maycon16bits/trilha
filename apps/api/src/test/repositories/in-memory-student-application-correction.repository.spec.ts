import type {
  CompleteStudentApplicationCorrection,
  StudentApplicationCorrectionRequest,
} from "../../application/identity/student";
import { Student } from "../../domain/identity/entities/student.entity";
import { ApprovalStatus, EducationLevel, SchoolSituation } from "../../domain/identity/enums";
import { UniqueEntityId } from "../../domain/shared/unique-entity-id";
import { InMemoryStudentApplicationCorrectionRepository } from "./in-memory-student-application-correction.repository";
import { InMemoryStudentRepository } from "./in-memory-student.repository";

async function setup() {
  const now = new Date("2026-12-09T12:00:00Z");
  const students = new InMemoryStudentRepository();
  const repository = new InMemoryStudentApplicationCorrectionRepository(students);
  const student = Student.create(
    {
      userId: new UniqueEntityId(),
      birthDate: new Date("2007-01-01"),
      educationLevel: EducationLevel.HIGH_SCHOOL_3,
      schoolName: "Escola Estadual",
      schoolSituation: SchoolSituation.STUDYING,
      emergencyContact: { name: "Joana Silva", relationship: "mãe", phone: "81988887777", isGuardian: true },
    },
    new Date("2026-12-08T12:00:00Z"),
  );
  await students.add(student);

  const request: StudentApplicationCorrectionRequest = {
    id: new UniqueEntityId(),
    studentId: student.id,
    coordinatorId: new UniqueEntityId(),
    fields: ["schoolName"],
    reason: "Confira os dados informados.",
    createdAt: now,
    expiresAt: new Date("2026-12-16T12:00:00Z"),
  };
  return { students, repository, student, request };
}

describe("InMemoryStudentApplicationCorrectionRepository", () => {
  it("stores the request and updates the application status and timestamp", async () => {
    const { students, repository, student, request } = await setup();

    await expect(repository.createForPendingApplication(request)).resolves.toBe(true);
    expect(repository.items).toEqual([request]);
    expect((await students.findById(student.id))?.toJSON()).toEqual({
      ...student.toJSON(),
      approvalStatus: ApprovalStatus.CORRECTION_REQUESTED,
      updatedAt: request.createdAt,
    });
  });

  it("does not store a request for an unknown application", async () => {
    const { repository, request } = await setup();

    await expect(repository.createForPendingApplication({ ...request, studentId: new UniqueEntityId() })).resolves.toBe(
      false,
    );
    expect(repository.items).toHaveLength(0);
  });

  it("does not store a request for an approved application", async () => {
    const { students, repository, student, request } = await setup();
    student.approve(request.coordinatorId, request.createdAt);
    await students.save(student);

    await expect(repository.createForPendingApplication(request)).resolves.toBe(false);
    expect(repository.items).toHaveLength(0);
    expect((await students.findById(student.id))?.approvalStatus).toBe(ApprovalStatus.APPROVED);
  });

  it("stores only one request when two submissions target the same application", async () => {
    const { repository, request } = await setup();
    const second = { ...request, id: new UniqueEntityId() };

    await expect(
      Promise.all([repository.createForPendingApplication(request), repository.createForPendingApplication(second)]),
    ).resolves.toEqual([true, false]);
    expect(repository.items).toEqual([request]);
  });

  it("keeps stored dates and fields independent of the input and returned items", async () => {
    const { repository, request } = await setup();
    const fields = ["schoolName"] as const;
    const mutableFields = [...fields];
    await repository.createForPendingApplication({ ...request, fields: mutableFields });

    mutableFields.pop();
    request.createdAt.setUTCFullYear(2030);
    repository.items[0]!.expiresAt.setUTCFullYear(2030);

    expect(repository.items[0]).toMatchObject({
      fields: ["schoolName"],
      createdAt: new Date("2026-12-09T12:00:00Z"),
      expiresAt: new Date("2026-12-16T12:00:00Z"),
    });
  });

  it("finds an open request by its student identifier", async () => {
    const { repository, request } = await setup();
    await repository.createForPendingApplication(request);

    await expect(repository.findLatestOpenByStudentId(request.studentId.toString())).resolves.toEqual({
      ...request,
      completedAt: null,
    });
    await expect(repository.findLatestOpenByStudentId(new UniqueEntityId().toString())).resolves.toBeNull();
  });

  it("completes an open request only once and returns the application to pending", async () => {
    const { repository, request, student, students } = await setup();
    await repository.createForPendingApplication(request);
    const input: CompleteStudentApplicationCorrection = {
      request: { ...request, completedAt: null },
      student,
      changedFields: new Set(["schoolName"]),
      now: request.createdAt,
    };

    await expect(Promise.all([repository.complete(input), repository.complete(input)])).resolves.toEqual([true, false]);
    await expect(repository.findLatestOpenByStudentId(request.studentId.toString())).resolves.toBeNull();
    await expect(repository.findLatestByStudentId(request.studentId.toString())).resolves.toMatchObject({
      completedAt: input.now,
    });
    expect((await students.findById(student.id))?.approvalStatus).toBe(ApprovalStatus.PENDING);
  });

  it("does not consume an expired request", async () => {
    const { repository, request, student, students } = await setup();
    await repository.createForPendingApplication(request);

    await expect(
      repository.complete({
        request: { ...request, completedAt: null },
        student,
        changedFields: new Set(["schoolName"]),
        now: request.expiresAt,
      }),
    ).resolves.toBe(false);
    await expect(repository.findLatestOpenByStudentId(request.studentId.toString())).resolves.toMatchObject({
      completedAt: null,
    });
    expect((await students.findById(student.id))?.approvalStatus).toBe(ApprovalStatus.CORRECTION_REQUESTED);
  });

  it("returns the selected fields and reason only for the owner of the correction", async () => {
    const { repository, request } = await setup();
    await repository.createForPendingApplication(request);
    const { fields, reason, createdAt, expiresAt } = request;
    await expect(repository.findLatestByStudentId(request.studentId.toString())).resolves.toEqual({
      fields,
      reason,
      createdAt,
      expiresAt,
      completedAt: null,
    });
    await expect(repository.findLatestByStudentId(new UniqueEntityId().toString())).resolves.toBeNull();
  });

  it("returns only the latest correction summary for the requested student", async () => {
    const { repository, student, request } = await setup();
    await repository.createForPendingApplication(request);
    await repository.complete({
      request: { ...request, completedAt: null },
      student,
      changedFields: new Set(),
      now: request.createdAt,
    });
    const latest = { ...request, id: new UniqueEntityId(), createdAt: new Date("2026-12-10") };
    await repository.createForPendingApplication(latest);
    await expect(repository.findLatestOpenByStudentId(student.id.toString())).resolves.toEqual({
      ...latest,
      completedAt: null,
    });

    await expect(repository.findLatestByStudentIds([new UniqueEntityId().toString()])).resolves.toEqual([]);
    await expect(repository.findLatestByStudentIds([student.id.toString()])).resolves.toEqual([
      { studentId: student.id.toString(), createdAt: latest.createdAt, expiresAt: latest.expiresAt, completedAt: null },
    ]);
  });
});

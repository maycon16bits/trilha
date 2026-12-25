import type {
  CompleteStudentApplicationCorrection,
  StudentApplicationCorrectionRequest,
} from "../../../application/identity/student";
import { Student } from "../../../domain/identity/entities/student.entity";
import { ApprovalStatus, EducationLevel, SchoolSituation } from "../../../domain/identity/enums";
import { UniqueEntityId } from "../../../domain/shared/unique-entity-id";
import type { Prisma, PrismaClient } from "../../../generated/prisma/client";
import { PrismaStudentApplicationCorrectionRepository } from "./prisma-student-application-correction.repository";

function setup() {
  const updateMany = jest.fn().mockResolvedValue({ count: 1 });
  const create = jest.fn().mockResolvedValue({});
  const claim = jest.fn().mockResolvedValue({ count: 1 });
  const findFirst = jest.fn();
  const findMany = jest.fn();
  const updateContact = jest.fn();
  const updateUser = jest.fn();
  const transaction = {
    student: { updateMany },
    studentApplicationCorrection: { create, updateMany: claim },
    emergencyContact: { update: updateContact },
    user: { update: updateUser },
  };
  const $transaction = jest.fn(async (work: (client: Prisma.TransactionClient) => Promise<unknown>) =>
    work(transaction as unknown as Prisma.TransactionClient),
  );
  const repository = new PrismaStudentApplicationCorrectionRepository({
    $transaction: $transaction as unknown as PrismaClient["$transaction"],
    studentApplicationCorrection: {
      findFirst,
      findMany,
    } as unknown as PrismaClient["studentApplicationCorrection"],
  });
  const request: StudentApplicationCorrectionRequest = {
    id: new UniqueEntityId(),
    studentId: new UniqueEntityId(),
    coordinatorId: new UniqueEntityId(),
    fields: ["schoolName", "emergencyContact.phone"],
    reason: "Confira os dados informados.",
    createdAt: new Date("2026-12-09T12:00:00Z"),
    expiresAt: new Date("2026-12-16T12:00:00Z"),
  };
  const student = Student.create(
    {
      userId: request.studentId,
      birthDate: new Date("2007-01-01"),
      educationLevel: EducationLevel.HIGH_SCHOOL_3,
      schoolName: "Escola Estadual",
      schoolSituation: SchoolSituation.STUDYING,
      emergencyContact: { name: "Joana Silva", relationship: "mãe", phone: "81988887777", isGuardian: true },
    },
    request.createdAt,
  );
  const input: CompleteStudentApplicationCorrection = {
    request: { ...request, completedAt: null },
    student,
    changedFields: new Set(["schoolName", "emergencyContact.phone", "name"]),
    name: "Maria Silva",
    now: request.createdAt,
  };
  return {
    repository,
    request,
    $transaction,
    updateMany,
    create,
    claim,
    findFirst,
    findMany,
    updateContact,
    updateUser,
    input,
  };
}

describe("PrismaStudentApplicationCorrectionRepository", () => {
  it("conditionally updates the pending application and inserts the request in the same transaction", async () => {
    const { repository, request, $transaction, updateMany, create } = setup();

    await expect(repository.createForPendingApplication(request)).resolves.toBe(true);
    expect($transaction).toHaveBeenCalledTimes(1);
    expect(updateMany).toHaveBeenCalledWith({
      where: { userId: request.studentId.toString(), approvalStatus: ApprovalStatus.PENDING },
      data: { approvalStatus: ApprovalStatus.CORRECTION_REQUESTED, updatedAt: request.createdAt },
    });
    expect(create).toHaveBeenCalledWith({
      data: {
        id: request.id.toString(),
        studentId: request.studentId.toString(),
        coordinatorId: request.coordinatorId.toString(),
        fields: ["schoolName", "emergencyContact.phone"],
        reason: request.reason,
        createdAt: request.createdAt,
        expiresAt: request.expiresAt,
      },
    });
    expect(updateMany.mock.invocationCallOrder[0]).toBeLessThan(create.mock.invocationCallOrder[0]!);
  });

  it("does not insert the request when there is no pending application to update", async () => {
    const { repository, request, updateMany, create } = setup();
    updateMany.mockResolvedValue({ count: 0 });

    await expect(repository.createForPendingApplication(request)).resolves.toBe(false);
    expect(create).not.toHaveBeenCalled();
  });

  it("propagates the insert failure out of the transaction", async () => {
    const { repository, request, create } = setup();
    const error = new Error("Insert failed");
    create.mockRejectedValue(error);

    await expect(repository.createForPendingApplication(request)).rejects.toBe(error);
  });

  it("looks up the latest open request by student and restores its identifiers", async () => {
    const { repository, request, findFirst } = setup();
    findFirst
      .mockResolvedValueOnce({
        ...request,
        id: request.id.toString(),
        studentId: request.studentId.toString(),
        coordinatorId: request.coordinatorId.toString(),
        completedAt: null,
      })
      .mockResolvedValueOnce(null);

    await expect(repository.findLatestOpenByStudentId(request.studentId.toString())).resolves.toEqual({
      ...request,
      completedAt: null,
    });
    expect(findFirst).toHaveBeenCalledWith({
      where: { studentId: request.studentId.toString(), completedAt: null },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: {
        id: true,
        studentId: true,
        coordinatorId: true,
        fields: true,
        reason: true,
        createdAt: true,
        expiresAt: true,
        completedAt: true,
      },
    });
    await expect(repository.findLatestOpenByStudentId(new UniqueEntityId().toString())).resolves.toBeNull();
  });

  it("claims a valid request and saves the corrected records in the same transaction", async () => {
    const { repository, request, input, $transaction, claim, updateMany, updateContact, updateUser } = setup();
    const studentId = request.studentId.toString();

    await expect(repository.complete(input)).resolves.toBe(true);
    expect($transaction).toHaveBeenCalledTimes(1);
    expect(claim).toHaveBeenCalledWith({
      where: { id: request.id.toString(), studentId, completedAt: null, expiresAt: { gt: input.now } },
      data: { completedAt: input.now },
    });
    expect(updateMany).toHaveBeenCalledWith({
      where: {
        userId: studentId,
        approvalStatus: ApprovalStatus.CORRECTION_REQUESTED,
        user: { status: "ACTIVE", role: "STUDENT" },
      },
      data: expect.objectContaining({ approvalStatus: ApprovalStatus.PENDING, schoolName: input.student.schoolName }),
    });
    expect(updateContact).toHaveBeenCalledWith({
      where: { studentId },
      data: { phone: input.student.emergencyContact.phone.value },
    });
    expect(updateUser).toHaveBeenCalledWith({
      where: { id: studentId },
      data: { name: input.name, updatedAt: input.now },
    });
  });

  it("does not update records if the request cannot be claimed", async () => {
    const { repository, input, claim, updateMany, updateContact, updateUser } = setup();
    claim.mockResolvedValue({ count: 0 });
    await expect(repository.complete(input)).resolves.toBe(false);
    for (const update of [updateMany, updateContact, updateUser]) expect(update).not.toHaveBeenCalled();
  });

  it("rejects the transaction callback when the application is no longer awaiting correction", async () => {
    const { repository, input, $transaction, updateMany, updateContact } = setup();
    updateMany.mockResolvedValue({ count: 0 });
    await expect(repository.complete(input)).resolves.toBe(false);
    await expect($transaction.mock.results[0]?.value).rejects.toMatchObject({
      code: "STUDENT_APPLICATION_CORRECTION_UNAVAILABLE",
    });
    expect(updateContact).not.toHaveBeenCalled();
  });

  it("propagates a write failure from the completion transaction", async () => {
    const { repository, input, updateContact, updateUser } = setup();
    const error = new Error("Contact update failed");
    updateContact.mockRejectedValue(error);
    await expect(repository.complete(input)).rejects.toBe(error);
    expect(updateUser).not.toHaveBeenCalled();
  });

  it("selects only the latest correction details for the specified student", async () => {
    const { repository, request, findFirst } = setup();
    const studentId = request.studentId.toString();
    const { fields, reason, createdAt, expiresAt } = request;
    const details = { fields, reason, createdAt, expiresAt, completedAt: null };
    findFirst.mockResolvedValueOnce(details).mockResolvedValueOnce(null);

    await expect(repository.findLatestByStudentId(studentId)).resolves.toEqual(details);
    expect(findFirst).toHaveBeenCalledWith({
      where: { studentId },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: { fields: true, reason: true, createdAt: true, expiresAt: true, completedAt: true },
    });
    await expect(repository.findLatestByStudentId(studentId)).resolves.toBeNull();
  });

  it("queries the latest correction summary for each requested student", async () => {
    const { repository, request, findMany } = setup();
    const studentId = request.studentId.toString();
    const summary = { studentId, createdAt: request.createdAt, expiresAt: request.expiresAt, completedAt: null };
    findMany.mockResolvedValue([summary]);

    await expect(repository.findLatestByStudentIds([studentId])).resolves.toEqual([summary]);
    await expect(repository.findLatestByStudentIds([])).resolves.toEqual([]);
    expect(findMany).toHaveBeenCalledTimes(1);
    expect(findMany).toHaveBeenCalledWith({
      where: { studentId: { in: [studentId] } },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      distinct: ["studentId"],
      select: { studentId: true, createdAt: true, expiresAt: true, completedAt: true },
    });
  });
});

import type { StudentApplicationCorrectionRequest } from "../../../application/identity/Student";
import { ApprovalStatus } from "../../../domain/identity/enums";
import { UniqueEntityId } from "../../../domain/shared/unique-entity-id";
import type { Prisma, PrismaClient } from "../../../generated/prisma/client";
import { PrismaStudentApplicationCorrectionRepository } from "./prisma-student-application-correction.repository";

function setup() {
  const updateMany = jest.fn().mockResolvedValue({ count: 1 });
  const create = jest.fn().mockResolvedValue({});
  const transaction = {
    student: { updateMany },
    studentApplicationCorrection: { create },
  };
  const $transaction = jest.fn(async (work: (client: Prisma.TransactionClient) => Promise<unknown>) =>
    work(transaction as unknown as Prisma.TransactionClient),
  );
  const repository = new PrismaStudentApplicationCorrectionRepository({
    $transaction: $transaction as unknown as PrismaClient["$transaction"],
  });
  const request: StudentApplicationCorrectionRequest = {
    id: new UniqueEntityId(),
    studentId: new UniqueEntityId(),
    coordinatorId: new UniqueEntityId(),
    fields: ["schoolName", "emergencyContact.phone"],
    tokenHash: "token-hash",
    createdAt: new Date("2026-12-09T12:00:00Z"),
    expiresAt: new Date("2026-12-16T12:00:00Z"),
  };
  return { repository, request, $transaction, updateMany, create };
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
        tokenHash: request.tokenHash,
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
});

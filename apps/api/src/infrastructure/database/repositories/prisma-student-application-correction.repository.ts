import type {
  StudentApplicationCorrectionRequest,
  StudentApplicationCorrectionRequestRepository,
} from "../../../application/identity/Student";
import { ApprovalStatus } from "../../../domain/identity/enums";
import type { PrismaClient } from "../../../generated/prisma/client";

export class PrismaStudentApplicationCorrectionRepository implements StudentApplicationCorrectionRequestRepository {
  constructor(private readonly prisma: Pick<PrismaClient, "$transaction">) {}

  async createForPendingApplication(request: StudentApplicationCorrectionRequest): Promise<boolean> {
    return this.prisma.$transaction(async (transaction) => {
      const studentId = request.studentId.toString();
      const result = await transaction.student.updateMany({
        where: { userId: studentId, approvalStatus: ApprovalStatus.PENDING },
        data: { approvalStatus: ApprovalStatus.CORRECTION_REQUESTED, updatedAt: request.createdAt },
      });
      if (result.count === 0) return false;

      await transaction.studentApplicationCorrection.create({
        data: {
          id: request.id.toString(),
          studentId,
          coordinatorId: request.coordinatorId.toString(),
          fields: [...request.fields],
          tokenHash: request.tokenHash,
          createdAt: request.createdAt,
          expiresAt: request.expiresAt,
        },
      });
      return true;
    });
  }
}

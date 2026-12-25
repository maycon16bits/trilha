import { Inject, Service } from "typedi";
import { PRISMA } from "../tokens";
import type {
  CompleteStudentApplicationCorrection,
  StoredStudentApplicationCorrection,
  StudentApplicationCorrectionDetails,
  StudentApplicationCorrectionDetailsReader,
  StudentApplicationCorrectionReader,
  StudentApplicationCorrectionSummary,
  StudentApplicationCorrectionSummaryReader,
  StudentApplicationCorrectionWriter,
  StudentApplicationCorrectionField,
  StudentApplicationCorrectionRequest,
  StudentApplicationCorrectionRequestRepository,
} from "../../../application/identity/student";
import { StudentApplicationCorrectionUnavailableError } from "../../../application/identity/student";
import { UniqueEntityId } from "../../../domain/shared/unique-entity-id";
import { ApprovalStatus, UserStatus, UserRole } from "../../../domain/identity/enums";
import type { PrismaClient } from "../../../generated/prisma/client";

@Service()
export class PrismaStudentApplicationCorrectionRepository
  implements
    StudentApplicationCorrectionRequestRepository,
    StudentApplicationCorrectionReader,
    StudentApplicationCorrectionDetailsReader,
    StudentApplicationCorrectionSummaryReader,
    StudentApplicationCorrectionWriter
{
  constructor(
    @Inject(PRISMA) private readonly prisma: Pick<PrismaClient, "$transaction" | "studentApplicationCorrection">,
  ) {}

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
          reason: request.reason,
          createdAt: request.createdAt,
          expiresAt: request.expiresAt,
        },
      });
      return true;
    });
  }

  async findLatestByStudentId(studentId: string): Promise<StudentApplicationCorrectionDetails | null> {
    const row = await this.prisma.studentApplicationCorrection.findFirst({
      where: { studentId },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: { fields: true, reason: true, createdAt: true, expiresAt: true, completedAt: true },
    });
    return row && { ...row, fields: row.fields as StudentApplicationCorrectionField[] };
  }

  async findLatestByStudentIds(ids: readonly string[]): Promise<StudentApplicationCorrectionSummary[]> {
    if (ids.length === 0) return [];
    return this.prisma.studentApplicationCorrection.findMany({
      where: { studentId: { in: [...ids] } },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      distinct: ["studentId"],
      select: { studentId: true, createdAt: true, expiresAt: true, completedAt: true },
    });
  }

  async findLatestOpenByStudentId(studentId: string): Promise<StoredStudentApplicationCorrection | null> {
    const row = await this.prisma.studentApplicationCorrection.findFirst({
      where: { studentId, completedAt: null },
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
    return (
      row && {
        ...row,
        id: new UniqueEntityId(row.id),
        studentId: new UniqueEntityId(row.studentId),
        coordinatorId: new UniqueEntityId(row.coordinatorId),
        fields: row.fields as StudentApplicationCorrectionField[],
      }
    );
  }

  async complete({
    request,
    student,
    changedFields,
    name,
    now,
  }: CompleteStudentApplicationCorrection): Promise<boolean> {
    try {
      return await this.prisma.$transaction(async (transaction) => {
        const studentId = request.studentId.toString();
        const claimed = await transaction.studentApplicationCorrection.updateMany({
          where: { id: request.id.toString(), studentId, completedAt: null, expiresAt: { gt: now } },
          data: { completedAt: now },
        });
        if (claimed.count === 0) return false;

        const updated = await transaction.student.updateMany({
          where: {
            userId: studentId,
            approvalStatus: ApprovalStatus.CORRECTION_REQUESTED,
            user: { status: UserStatus.ACTIVE, role: UserRole.STUDENT },
          },
          data: {
            birthDate: changedFields.has("birthDate") ? student.birthDate : undefined,
            educationLevel: changedFields.has("educationLevel") ? student.educationLevel : undefined,
            schoolName: changedFields.has("schoolName") ? student.schoolName : undefined,
            schoolSituation: changedFields.has("schoolSituation") ? student.schoolSituation : undefined,
            schoolType: changedFields.has("schoolType") ? student.schoolType : undefined,
            approvalStatus: ApprovalStatus.PENDING,
            updatedAt: now,
          },
        });
        if (updated.count === 0) throw new StudentApplicationCorrectionUnavailableError();

        const contactChanges = Object.entries(student.emergencyContact.toJSON()).filter(([field]) =>
          changedFields.has(`emergencyContact.${field}` as StudentApplicationCorrectionField),
        );
        if (contactChanges.length > 0) {
          await transaction.emergencyContact.update({
            where: { studentId },
            data: Object.fromEntries(contactChanges),
          });
        }
        if (name !== undefined) {
          await transaction.user.update({ where: { id: studentId }, data: { name, updatedAt: now } });
        }
        return true;
      });
    } catch (error) {
      if (error instanceof StudentApplicationCorrectionUnavailableError) return false;
      throw error;
    }
  }
}

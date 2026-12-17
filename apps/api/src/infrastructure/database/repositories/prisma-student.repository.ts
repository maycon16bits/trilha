import { Inject, Service } from "typedi";
import { PRISMA } from "../tokens";
import { InvalidStatusTransitionError } from "../../../domain/errors/invalid-status-transition.error";
import { EmergencyContact } from "../../../domain/identity/entities/emergency-contact.entity";
import { ApprovalStatus, EducationLevel, SchoolSituation, SchoolType } from "../../../domain/identity/enums";
import { Phone } from "../../../domain/identity/value-objects";
import { UniqueEntityId } from "../../../domain/shared/unique-entity-id";
import { Student } from "../../../domain/identity/entities/student.entity";
import type {
  StudentApplicationSummary,
  StudentRepository,
} from "../../../domain/identity/repositories/student.repository";
import type { Prisma } from "../../../generated/prisma/client";

@Service()
export class PrismaStudentRepository implements StudentRepository {
  constructor(
    @Inject(PRISMA)
    private readonly prisma: {
      student: Pick<Prisma.TransactionClient["student"], "findMany" | "create" | "findUnique" | "updateMany">;
    },
  ) {}

  async findApplicationSummaries(): Promise<StudentApplicationSummary[]> {
    const rows = await this.prisma.student.findMany({
      select: { userId: true, approvalStatus: true, createdAt: true },
    });
    return rows.map((row) => ({ ...row, approvalStatus: ApprovalStatus[row.approvalStatus] }));
  }

  async findById(id: UniqueEntityId): Promise<Student | null> {
    const row = await this.prisma.student.findUnique({
      where: { userId: id.toString() },
      include: { emergencyContact: true },
    });
    if (!row?.emergencyContact) return null;

    const contact = row.emergencyContact;
    return Student.restore(
      {
        ...row,
        educationLevel: EducationLevel[row.educationLevel],
        schoolSituation: SchoolSituation[row.schoolSituation],
        schoolType: row.schoolType ? SchoolType[row.schoolType] : null,
        approvalStatus: ApprovalStatus[row.approvalStatus],
        decidedBy: row.approvedBy ? new UniqueEntityId(row.approvedBy) : null,
        decidedAt: row.approvedAt,
        emergencyContact: EmergencyContact.restore(
          { ...contact, phone: Phone.create(contact.phone) },
          new UniqueEntityId(contact.id),
        ),
      },
      id,
    );
  }

  async add(student: Student): Promise<void> {
    await this.prisma.student.create({
      data: {
        userId: student.id.toString(),
        birthDate: student.birthDate,
        educationLevel: student.educationLevel,
        schoolName: student.schoolName,
        schoolSituation: student.schoolSituation,
        schoolType: student.schoolType,
        approvalStatus: student.approvalStatus,
        createdAt: student.createdAt,
        updatedAt: student.updatedAt,
        emergencyContact: {
          create: {
            id: student.emergencyContact.id.toString(),
            ...student.emergencyContact.toJSON(),
          },
        },
      },
    });
  }

  async save(student: Student): Promise<void> {
    const result = await this.prisma.student.updateMany({
      where: { userId: student.id.toString(), approvalStatus: ApprovalStatus.PENDING },
      data: {
        approvalStatus: student.approvalStatus,
        approvedBy: student.decidedBy?.toString() ?? null,
        approvedAt: student.decidedAt,
        rejectionReason: student.rejectionReason,
        updatedAt: student.updatedAt,
      },
    });

    if (result.count === 0) {
      throw new InvalidStatusTransitionError("A candidatura não está mais pendente");
    }
  }
}

import type { Student } from "../../../domain/identity/entities/student.entity";
import type { StudentRepository } from "../../../domain/identity/repositories/student.repository";
import type { Prisma } from "../../../generated/prisma/client";

export class PrismaStudentRepository implements Pick<StudentRepository, "add"> {
  constructor(private readonly prisma: { student: Pick<Prisma.TransactionClient["student"], "create"> }) {}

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
}

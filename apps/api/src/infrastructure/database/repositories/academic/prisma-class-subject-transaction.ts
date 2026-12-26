import { Inject, Service } from "typedi";
import type {
  ClassSubjectReferences,
  ClassSubjectRepositories,
  ClassSubjectTransaction,
} from "../../../../domain/academic/repositories/class-subject-transaction";
import type { PrismaClient } from "../../../../generated/prisma/client";
import { PRISMA } from "../../tokens";
import { PrismaStaffProfileRepository } from "../prisma-staff-profile.repository";
import { PrismaUserRepository } from "../prisma-user.repository";
import { PrismaClassGroupRepository } from "./prisma-class-group.repository";
import { PrismaClassSubjectRepository } from "./prisma-class-subject.repository";
import { PrismaSubjectRepository } from "./prisma-subject.repository";

@Service()
export class PrismaClassSubjectTransaction implements ClassSubjectTransaction {
  constructor(@Inject(PRISMA) private readonly prisma: Pick<PrismaClient, "$transaction">) {}

  run<T>(
    { classGroupId, teacherId, subjectId }: ClassSubjectReferences,
    work: (repositories: ClassSubjectRepositories) => Promise<T>,
  ): Promise<T> {
    return this.prisma.$transaction(async (tx) => {
      // Serializa alterações da mesma grade e mantém os dados validados estáveis até a gravação.
      await tx.$queryRaw`SELECT id FROM class_groups WHERE id = ${classGroupId.toString()}::uuid FOR NO KEY UPDATE`;
      await tx.$queryRaw`
        SELECT u.id FROM users u JOIN staff_profiles p ON p.user_id = u.id
        WHERE u.id = ${teacherId.toString()}::uuid FOR SHARE OF u, p
      `;
      if (subjectId) {
        await tx.$queryRaw`SELECT id FROM subjects WHERE id = ${subjectId.toString()}::uuid FOR SHARE`;
      }
      return work({
        groups: new PrismaClassGroupRepository(tx),
        subjects: new PrismaSubjectRepository(tx),
        users: new PrismaUserRepository(tx),
        staff: new PrismaStaffProfileRepository(tx),
        links: new PrismaClassSubjectRepository(tx),
      });
    });
  }
}

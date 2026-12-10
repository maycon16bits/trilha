import { Inject, Service } from "typedi";
import { PRISMA } from "../tokens";
import type { StudentRegistrationRepository } from "../../../application/identity/Student/accept-student-invitation.use-case";
import type { Invitation } from "../../../domain/identity/entities/invitation.entity";
import type { Student } from "../../../domain/identity/entities/student.entity";
import type { User } from "../../../domain/identity/entities/user.entity";
import type { PrismaClient } from "../../../generated/prisma/client";
import { PrismaInvitationRepository } from "./prisma-invitation.repository";
import { PrismaStudentRepository } from "./prisma-student.repository";
import { PrismaUserRepository } from "./prisma-user.repository";

@Service()
export class PrismaStudentRegistrationRepository implements StudentRegistrationRepository {
  constructor(@Inject(PRISMA) private readonly prisma: Pick<PrismaClient, "$transaction">) {}

  async save(user: User, student: Student, invitation: Invitation): Promise<void> {
    await this.prisma.$transaction(async (transaction) => {
      await new PrismaUserRepository(transaction).add(user);
      await new PrismaStudentRepository(transaction).add(student);
      await new PrismaInvitationRepository(transaction).save(invitation);
    });
  }
}

import { Inject, Service } from "typedi";
import type { Invitation, StaffProfile, User } from "../../../domain/identity/entities";
import type { TeacherRegistrationRepository } from "../../../domain/identity/repositories";
import type { PrismaClient } from "../../../generated/prisma/client";
import { PRISMA } from "../tokens";
import { PrismaInvitationRepository } from "./prisma-invitation.repository";
import { PrismaStaffProfileRepository } from "./prisma-staff-profile.repository";
import { PrismaUserRepository } from "./prisma-user.repository";

@Service()
export class PrismaTeacherRegistrationRepository implements TeacherRegistrationRepository {
  constructor(@Inject(PRISMA) private readonly prisma: Pick<PrismaClient, "$transaction">) {}

  async save(user: User, profile: StaffProfile, invitation: Invitation): Promise<void> {
    await this.prisma.$transaction(async (transaction) => {
      await new PrismaUserRepository(transaction).add(user);
      await new PrismaStaffProfileRepository(transaction).add(profile);
      await new PrismaInvitationRepository(transaction).save(invitation);
    });
  }
}

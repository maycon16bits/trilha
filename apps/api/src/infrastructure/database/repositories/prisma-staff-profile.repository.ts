import { Inject, Service } from "typedi";
import { StaffProfile } from "../../../domain/identity/entities/staff-profile.entity";
import type { StaffProfileRepository } from "../../../domain/identity/repositories/staff-profile.repository";
import type { UniqueEntityId } from "../../../domain/shared/unique-entity-id";
import type { PrismaClient } from "../../../generated/prisma/client";
import { PRISMA } from "../tokens";

@Service()
export class PrismaStaffProfileRepository implements Pick<StaffProfileRepository, "findById"> {
  constructor(@Inject(PRISMA) private readonly prisma: Pick<PrismaClient, "staffProfile">) {}

  async findById(id: UniqueEntityId): Promise<StaffProfile | null> {
    const row = await this.prisma.staffProfile.findUnique({ where: { userId: id.toString() } });
    return row ? StaffProfile.restore(row, id) : null;
  }
}

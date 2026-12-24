import { Inject, Service } from "typedi";
import { ConflictError } from "../../../domain/errors/conflict.error";
import type { StaffProfile } from "../../../domain/identity/entities/staff-profile.entity";
import type { StaffProfileRepository } from "../../../domain/identity/repositories/staff-profile.repository";
import type { UniqueEntityId } from "../../../domain/shared/unique-entity-id";
import { Prisma, type PrismaClient } from "../../../generated/prisma/client";
import { staffProfileFromRow, staffProfileToRow } from "../mappers/staff-profile.mapper";
import { PRISMA } from "../tokens";

@Service()
export class PrismaStaffProfileRepository implements Pick<StaffProfileRepository, "findById" | "add"> {
  constructor(@Inject(PRISMA) private readonly prisma: Pick<PrismaClient, "staffProfile">) {}

  async findById(id: UniqueEntityId): Promise<StaffProfile | null> {
    const row = await this.prisma.staffProfile.findUnique({ where: { userId: id.toString() } });
    return row ? staffProfileFromRow(row) : null;
  }

  async add(profile: StaffProfile): Promise<void> {
    try {
      await this.prisma.staffProfile.create({ data: staffProfileToRow(profile) });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new ConflictError("Já existe um perfil de equipe para esta conta", "STAFF_PROFILE_ALREADY_EXISTS");
      }
      throw error;
    }
  }
}

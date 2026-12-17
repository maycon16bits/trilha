import { Inject, Service } from "typedi";
import { PRISMA } from "../tokens";
import { ConflictError } from "../../../domain/errors/conflict.error";
import type { Invitation } from "../../../domain/identity/entities/invitation.entity";
import type { InvitationRepository } from "../../../domain/identity/repositories/invitation.repository";
import { UserRole } from "../../../domain/identity/enums";
import type { Email } from "../../../domain/identity/value-objects";
import { Prisma } from "../../../generated/prisma/client";
import { invitationFromRow, invitationToRow } from "../mappers/invitation.mapper";

@Service()
export class PrismaInvitationRepository implements InvitationRepository {
  constructor(
    @Inject(PRISMA)
    private readonly prisma: {
      invitation: Pick<
        Prisma.TransactionClient["invitation"],
        "findMany" | "findUnique" | "findFirst" | "create" | "updateMany"
      >;
    },
  ) {}

  async findStudentInvitations(): Promise<Invitation[]> {
    const rows = await this.prisma.invitation.findMany({ where: { role: UserRole.STUDENT } });
    return rows.map(invitationFromRow);
  }

  async findByTokenHash(tokenHash: string): Promise<Invitation | null> {
    const row = await this.prisma.invitation.findUnique({ where: { tokenHash } });
    return row === null ? null : invitationFromRow(row);
  }

  async findOpenByEmail(email: Email, now: Date): Promise<Invitation | null> {
    const row = await this.prisma.invitation.findFirst({
      where: { email: email.value, usedAt: null, revokedAt: null, createdAt: { lte: now }, expiresAt: { gt: now } },
    });
    return row === null ? null : invitationFromRow(row);
  }

  async add(invitation: Invitation): Promise<void> {
    try {
      await this.prisma.invitation.create({ data: invitationToRow(invitation) });
    } catch (error) {
      if (error instanceof Error && error.message.includes("invitations_no_overlapping_open_email")) {
        throw new ConflictError("An open invitation already exists for this email", "INVITATION_ALREADY_OPEN");
      }
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new ConflictError("Invitation already exists", "INVITATION_ALREADY_EXISTS");
      }
      throw error;
    }
  }

  async save(invitation: Invitation): Promise<void> {
    const usedAt = invitation.usedAt;
    let count: number;
    try {
      ({ count } = await this.prisma.invitation.updateMany({
        where: {
          id: invitation.id.toString(),
          usedAt: null,
          revokedAt: null,
          ...(usedAt && { expiresAt: { gt: usedAt } }),
        },
        data: {
          usedAt,
          revokedAt: invitation.revokedAt,
          userId: invitation.userId?.toString() ?? null,
        },
      }));
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new ConflictError("Account is already linked to another invitation", "INVITATION_ALREADY_EXISTS");
      }
      throw error;
    }
    if (count === 0) {
      throw new ConflictError("Invitation is unavailable for update", "INVITATION_UPDATE_CONFLICT");
    }
  }
}

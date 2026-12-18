import type { Invitation as InvitationRow } from "../../../generated/prisma/client";
import { Invitation } from "../../../domain/identity/entities/invitation.entity";
import { UserRole } from "../../../domain/identity/enums";
import { Email, Phone } from "../../../domain/identity/value-objects";
import { UniqueEntityId } from "../../../domain/shared/unique-entity-id";

export function invitationToRow(invitation: Invitation): InvitationRow {
  return {
    ...invitation.toJSON(),
    tokenHash: invitation.tokenHash,
    encryptedToken: invitation.encryptedToken,
    createdAt: invitation.createdAt,
    expiresAt: invitation.expiresAt,
    usedAt: invitation.usedAt,
    revokedAt: invitation.revokedAt,
  };
}

export function invitationFromRow(row: InvitationRow): Invitation {
  return Invitation.restore(
    {
      ...row,
      role: UserRole[row.role],
      email: Email.create(row.email),
      phone: Phone.create(row.phone),
      invitedBy: new UniqueEntityId(row.invitedBy),
      userId: row.userId === null ? null : new UniqueEntityId(row.userId),
    },
    new UniqueEntityId(row.id),
  );
}

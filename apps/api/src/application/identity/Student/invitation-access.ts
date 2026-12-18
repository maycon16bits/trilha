import { Invitation } from "../../../domain/identity/entities/invitation.entity";
import { InvitationStatus, UserRole, UserStatus } from "../../../domain/identity/enums";
import type { InvitationRepository, UserRepository } from "../../../domain/identity/repositories";
import { InvitationNotFoundError } from "../../../domain/errors/invitation-not-found.error";
import { UnauthorizedError } from "../../../domain/errors/unauthorized.error";
import { UniqueEntityId } from "../../../domain/shared/unique-entity-id";
import type { InvitationTokenCipher } from "./invitation-token-cipher";

export interface InvitationAccessInput {
  coordinatorId: string;
  invitationId: string;
}

export async function findStudentInvitation(
  input: InvitationAccessInput,
  users: UserRepository,
  invitations: InvitationRepository,
): Promise<Invitation> {
  const coordinator = await users.findById(new UniqueEntityId(input.coordinatorId));
  if (coordinator?.role !== UserRole.COORDINATOR || coordinator.status !== UserStatus.ACTIVE) {
    throw new UnauthorizedError("Apenas coordenadores ativos podem consultar convites");
  }
  const invitation = await invitations.findById(new UniqueEntityId(input.invitationId));
  if (!invitation || invitation.role !== UserRole.STUDENT) throw new InvitationNotFoundError();
  return invitation;
}

export function recoverInvitationToken(
  invitation: Invitation,
  now: Date,
  cipher: InvitationTokenCipher,
  tokens: { hashToken(token: string): string },
): string | null {
  if (invitation.statusAt(now) !== InvitationStatus.OPEN || !invitation.encryptedToken) return null;
  const token = cipher.decrypt(invitation.encryptedToken, invitation.id.toString());
  return token && tokens.hashToken(token) === invitation.tokenHash ? token : null;
}

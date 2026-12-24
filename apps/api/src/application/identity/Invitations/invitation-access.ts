import type { Invitation } from "../../../domain/identity/entities/invitation.entity";
import { InvitationStatus, UserRole, UserStatus } from "../../../domain/identity/enums";
import type { InvitationRepository, UserRepository } from "../../../domain/identity/repositories";
import { InvitationNotFoundError } from "../../../domain/errors/invitation-not-found.error";
import { InvalidInvitationError } from "../../../domain/errors/invalid-invitation.error";
import { UnauthorizedError } from "../../../domain/errors/unauthorized.error";
import { UniqueEntityId } from "../../../domain/shared/unique-entity-id";
import type {
  InvitationTokenCipher,
  InvitationTokenService,
} from "../../../domain/identity/services/invitation-token-cipher";

export type InvitationRole = UserRole.STUDENT | UserRole.TEACHER;
type TokenHasher = Pick<InvitationTokenService, "hashToken">;

export interface InvitationAccessInput {
  coordinatorId: string;
  invitationId: string;
}

export async function requireActiveCoordinator(coordinatorId: string, users: Pick<UserRepository, "findById">) {
  const id = new UniqueEntityId(coordinatorId);
  const coordinator = await users.findById(id);
  if (coordinator?.role !== UserRole.COORDINATOR || coordinator.status !== UserStatus.ACTIVE) {
    throw new UnauthorizedError("Apenas coordenadores ativos podem gerenciar convites");
  }
  return id;
}

export async function findInvitation(
  input: InvitationAccessInput,
  role: InvitationRole,
  users: Pick<UserRepository, "findById">,
  invitations: Pick<InvitationRepository, "findById">,
): Promise<Invitation> {
  await requireActiveCoordinator(input.coordinatorId, users);
  const invitation = await invitations.findById(new UniqueEntityId(input.invitationId));
  if (!invitation || invitation.role !== role) throw new InvitationNotFoundError();
  return invitation;
}

export function recoverInvitationToken(
  invitation: Invitation,
  now: Date,
  cipher: InvitationTokenCipher,
  tokens: TokenHasher,
): string | null {
  if (invitation.statusAt(now) !== InvitationStatus.OPEN || !invitation.encryptedToken) return null;
  const token = cipher.decrypt(invitation.encryptedToken, invitation.id.toString());
  return token && tokens.hashToken(token) === invitation.tokenHash ? token : null;
}

export function invitationDetails(invitation: Invitation, cipher: InvitationTokenCipher, tokens: TokenHasher) {
  const now = new Date();
  const status = invitation.statusAt(now);
  const token = recoverInvitationToken(invitation, now, cipher, tokens);
  return {
    invitationId: invitation.id.toString(),
    email: invitation.email.value,
    phone: invitation.phone.value,
    status,
    createdAt: invitation.createdAt,
    expiresAt: invitation.expiresAt,
    linkStatus: status !== InvitationStatus.OPEN ? "CLOSED" : token ? "AVAILABLE" : "UNRECOVERABLE",
    token,
  };
}

export async function getInvitationContacts(
  token: string,
  role: InvitationRole,
  invitations: Pick<InvitationRepository, "findByTokenHash">,
  tokens: TokenHasher,
) {
  const invitation = await invitations.findByTokenHash(tokens.hashToken(token));
  if (invitation?.role !== role || invitation.statusAt(new Date()) !== InvitationStatus.OPEN) {
    throw new InvalidInvitationError();
  }
  return { email: invitation.email.value, phone: invitation.phone.value };
}

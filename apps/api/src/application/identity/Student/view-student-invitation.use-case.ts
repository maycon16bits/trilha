import { Inject, Service } from "typedi";
import { CRYPTO_SERVICE, INVITATION_REPOSITORY, INVITATION_TOKEN_CIPHER, USER_REPOSITORY } from "../../tokens";
import { InvitationStatus } from "../../../domain/identity/enums";
import type { InvitationRepository, UserRepository } from "../../../domain/identity/repositories";
import type { InvitationTokenCipher } from "./invitation-token-cipher";
import { findStudentInvitation, recoverInvitationToken, type InvitationAccessInput } from "./invitation-access";

@Service()
export class ViewStudentInvitationUseCase {
  constructor(
    @Inject(USER_REPOSITORY) private readonly users: UserRepository,
    @Inject(INVITATION_REPOSITORY) private readonly invitations: InvitationRepository,
    @Inject(INVITATION_TOKEN_CIPHER) private readonly cipher: InvitationTokenCipher,
    @Inject(CRYPTO_SERVICE) private readonly tokens: { hashToken(token: string): string },
  ) {}

  async execute(input: InvitationAccessInput) {
    const invitation = await findStudentInvitation(input, this.users, this.invitations);
    const now = new Date();
    const status = invitation.statusAt(now);
    const token = recoverInvitationToken(invitation, now, this.cipher, this.tokens);
    return {
      invitationId: invitation.id.toString(),
      email: invitation.email.value,
      phone: invitation.phone.value,
      status: status === InvitationStatus.OPEN ? "AWAITING_SUBMISSION" : status,
      createdAt: invitation.createdAt,
      expiresAt: invitation.expiresAt,
      linkStatus: status !== InvitationStatus.OPEN ? "CLOSED" : token ? "AVAILABLE" : "UNRECOVERABLE",
      token,
    };
  }
}

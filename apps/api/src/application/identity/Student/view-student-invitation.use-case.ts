import { Inject, Service } from "typedi";
import { CRYPTO_SERVICE, INVITATION_REPOSITORY, INVITATION_TOKEN_CIPHER, USER_REPOSITORY } from "../../tokens";
import { InvitationStatus, UserRole } from "../../../domain/identity/enums";
import type { InvitationRepository, UserRepository } from "../../../domain/identity/repositories";
import type { InvitationTokenCipher } from "../../../domain/identity/services/invitation-token-cipher";
import { findInvitation, invitationDetails, type InvitationAccessInput } from "../Invitations/invitation-access";

@Service()
export class ViewStudentInvitationUseCase {
  constructor(
    @Inject(USER_REPOSITORY) private readonly users: Pick<UserRepository, "findById">,
    @Inject(INVITATION_REPOSITORY) private readonly invitations: Pick<InvitationRepository, "findById">,
    @Inject(INVITATION_TOKEN_CIPHER) private readonly cipher: InvitationTokenCipher,
    @Inject(CRYPTO_SERVICE) private readonly tokens: { hashToken(token: string): string },
  ) {}

  async execute(input: InvitationAccessInput) {
    const invitation = await findInvitation(input, UserRole.STUDENT, this.users, this.invitations);
    const details = invitationDetails(invitation, this.cipher, this.tokens);
    return { ...details, status: details.status === InvitationStatus.OPEN ? "AWAITING_SUBMISSION" : details.status };
  }
}

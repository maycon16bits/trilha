import { Inject, Service } from "typedi";
import { CRYPTO_SERVICE, INVITATION_REPOSITORY, INVITATION_TOKEN_CIPHER, USER_REPOSITORY } from "../../tokens";
import { UserRole } from "../../../domain/identity/enums";
import type { InvitationRepository, UserRepository } from "../../../domain/identity/repositories";
import type { InvitationTokenCipher } from "../../../domain/identity/services/invitation-token-cipher";
import { findInvitation, invitationDetails, type InvitationAccessInput } from "../Invitations/invitation-access";

@Service()
export class ViewTeacherInvitationUseCase {
  constructor(
    @Inject(USER_REPOSITORY) private readonly users: Pick<UserRepository, "findById">,
    @Inject(INVITATION_REPOSITORY) private readonly invitations: Pick<InvitationRepository, "findById">,
    @Inject(INVITATION_TOKEN_CIPHER) private readonly cipher: InvitationTokenCipher,
    @Inject(CRYPTO_SERVICE) private readonly tokens: { hashToken(token: string): string },
  ) {}

  async execute(input: InvitationAccessInput) {
    const invitation = await findInvitation(input, UserRole.TEACHER, this.users, this.invitations);
    return invitationDetails(invitation, this.cipher, this.tokens);
  }
}

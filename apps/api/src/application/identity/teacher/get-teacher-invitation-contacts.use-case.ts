import { Inject, Service } from "typedi";
import { CRYPTO_SERVICE, INVITATION_REPOSITORY } from "../../tokens";
import { UserRole } from "../../../domain/identity/enums";
import type { InvitationRepository } from "../../../domain/identity/repositories";
import { getInvitationContacts } from "../invitations/invitation-access";

@Service()
export class GetTeacherInvitationContactsUseCase {
  constructor(
    @Inject(INVITATION_REPOSITORY) private readonly invitations: Pick<InvitationRepository, "findByTokenHash">,
    @Inject(CRYPTO_SERVICE) private readonly tokens: { hashToken(token: string): string },
  ) {}

  execute({ token }: { token: string }) {
    return getInvitationContacts(token, UserRole.TEACHER, this.invitations, this.tokens);
  }
}

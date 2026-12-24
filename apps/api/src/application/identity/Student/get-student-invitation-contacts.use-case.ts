import { Inject, Service } from "typedi";
import { CRYPTO_SERVICE, INVITATION_REPOSITORY } from "../../tokens";
import { InvalidInvitationError } from "../../../domain/errors/invalid-invitation.error";
import { InvitationStatus, UserRole } from "../../../domain/identity/enums";
import type { InvitationRepository } from "../../../domain/identity/repositories";

@Service()
export class GetStudentInvitationContactsUseCase {
  constructor(
    @Inject(INVITATION_REPOSITORY) private readonly invitations: Pick<InvitationRepository, "findByTokenHash">,
    @Inject(CRYPTO_SERVICE) private readonly tokens: { hashToken(token: string): string },
  ) {}

  async execute({ token }: { token: string }): Promise<{ email: string; phone: string }> {
    const invitation = await this.invitations.findByTokenHash(this.tokens.hashToken(token));
    if (invitation?.role !== UserRole.STUDENT || invitation.statusAt(new Date()) !== InvitationStatus.OPEN) {
      throw new InvalidInvitationError();
    }

    return { email: invitation.email.value, phone: invitation.phone.value };
  }
}

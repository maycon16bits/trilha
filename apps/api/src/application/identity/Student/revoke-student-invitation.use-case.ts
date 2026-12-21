import { Inject, Service } from "typedi";
import { INVITATION_REPOSITORY, USER_REPOSITORY } from "../../tokens";
import { InvitationStatus } from "../../../domain/identity/enums";
import type { InvitationRepository, UserRepository } from "../../../domain/identity/repositories";
import { findStudentInvitation, type InvitationAccessInput } from "./invitation-access";

@Service()
export class RevokeStudentInvitationUseCase {
  constructor(
    @Inject(USER_REPOSITORY) private readonly users: UserRepository,
    @Inject(INVITATION_REPOSITORY) private readonly invitations: InvitationRepository,
  ) {}

  async execute(input: InvitationAccessInput) {
    const invitation = await findStudentInvitation(input, this.users, this.invitations);
    const now = new Date();

    invitation.revoke(now);
    await this.invitations.save(invitation);

    return { invitationId: invitation.id.toString(), status: InvitationStatus.REVOKED, revokedAt: now };
  }
}

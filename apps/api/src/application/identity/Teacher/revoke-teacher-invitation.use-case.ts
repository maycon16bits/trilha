import { Inject, Service } from "typedi";
import { INVITATION_REPOSITORY, USER_REPOSITORY } from "../../tokens";
import { InvitationStatus, UserRole } from "../../../domain/identity/enums";
import type { InvitationRepository, UserRepository } from "../../../domain/identity/repositories";
import { findInvitation, type InvitationAccessInput } from "../Invitations/invitation-access";

@Service()
export class RevokeTeacherInvitationUseCase {
  constructor(
    @Inject(USER_REPOSITORY) private readonly users: Pick<UserRepository, "findById">,
    @Inject(INVITATION_REPOSITORY) private readonly invitations: Pick<InvitationRepository, "findById" | "save">,
  ) {}

  async execute(input: InvitationAccessInput) {
    const invitation = await findInvitation(input, UserRole.TEACHER, this.users, this.invitations);
    const now = new Date();

    invitation.revoke(now);
    await this.invitations.save(invitation);

    return { invitationId: invitation.id.toString(), status: InvitationStatus.REVOKED, revokedAt: now };
  }
}

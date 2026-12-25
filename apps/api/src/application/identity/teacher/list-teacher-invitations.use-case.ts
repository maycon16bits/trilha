import { Inject, Service } from "typedi";
import { INVITATION_REPOSITORY, USER_REPOSITORY } from "../../tokens";
import { BadRequestError } from "../../../domain/errors/bad-request.error";
import { InvitationStatus } from "../../../domain/identity/enums";
import type { InvitationRepository, UserRepository } from "../../../domain/identity/repositories";
import { requireActiveCoordinator } from "../invitations/invitation-access";

interface ListTeacherInvitationsInput {
  coordinatorId: string;
  status?: string;
  page?: number;
  limit?: number;
}

const allowedStatuses = new Set<string>(Object.values(InvitationStatus));

@Service()
export class ListTeacherInvitationsUseCase {
  constructor(
    @Inject(USER_REPOSITORY) private readonly users: Pick<UserRepository, "findById">,
    @Inject(INVITATION_REPOSITORY) private readonly invitations: Pick<InvitationRepository, "findTeacherInvitations">,
  ) {}

  async execute({ coordinatorId, status, page = 1, limit = 20 }: ListTeacherInvitationsInput) {
    await requireActiveCoordinator(coordinatorId, this.users);
    if (!Number.isSafeInteger(page) || page < 1 || !Number.isSafeInteger(limit) || limit < 1 || limit > 100) {
      throw new BadRequestError("Informe uma página válida e um limite entre 1 e 100");
    }
    if (status !== undefined && !allowedStatuses.has(status)) {
      throw new BadRequestError("Status de convite inválido");
    }

    const invitations = await this.invitations.findTeacherInvitations();
    const now = new Date();
    const items = invitations
      .map((invitation) => ({
        invitationId: invitation.id.toString(),
        email: invitation.email.value,
        status: invitation.statusAt(now),
        createdAt: invitation.createdAt,
        expiresAt: invitation.expiresAt,
      }))
      .filter((item) => !status || item.status === status)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime() || a.invitationId.localeCompare(b.invitationId));

    const offset = (page - 1) * limit;
    return {
      items: items.slice(offset, offset + limit),
      pagination: { page, limit, total: items.length, totalPages: Math.ceil(items.length / limit) },
    };
  }
}

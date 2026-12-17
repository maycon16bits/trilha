import { Inject, Service } from "typedi";
import { BadRequestError } from "../../../domain/errors/bad-request.error";
import { UnauthorizedError } from "../../../domain/errors/unauthorized.error";
import type { Invitation } from "../../../domain/identity/entities/invitation.entity";
import { ApprovalStatus, InvitationStatus, UserRole, UserStatus } from "../../../domain/identity/enums";
import type { InvitationRepository, StudentRepository, UserRepository } from "../../../domain/identity/repositories";
import type { StudentApplicationSummary } from "../../../domain/identity/repositories/student.repository";
import type { StudentAccountSummary } from "../../../domain/identity/repositories/user.repository";
import { UniqueEntityId } from "../../../domain/shared/unique-entity-id";
import {
  INVITATION_REPOSITORY,
  STUDENT_APPLICATION_CORRECTION_REPOSITORY,
  STUDENT_REPOSITORY,
  USER_REPOSITORY,
} from "../../tokens";
import type {
  StudentApplicationCorrectionSummary,
  StudentApplicationCorrectionSummaryReader,
} from "./student-application-correction";

const INVITATION_DISPLAY_STATUS = {
  [InvitationStatus.OPEN]: "AWAITING_SUBMISSION",
  [InvitationStatus.EXPIRED]: "INVITATION_EXPIRED",
  [InvitationStatus.REVOKED]: "INVITATION_REVOKED",
} as const;

export type StudentApplicationListStatus =
  | `${ApprovalStatus}`
  | (typeof INVITATION_DISPLAY_STATUS)[keyof typeof INVITATION_DISPLAY_STATUS]
  | "CORRECTION_EXPIRED";

const ALLOWED_STATUSES = new Set<StudentApplicationListStatus>([
  ...Object.values(ApprovalStatus),
  ...Object.values(INVITATION_DISPLAY_STATUS),
  "CORRECTION_EXPIRED",
]);

interface ListStudentApplicationsInput {
  coordinatorId: string;
  status?: StudentApplicationListStatus;
  search?: string;
  page?: number;
  limit?: number;
}

interface StudentApplicationListItem {
  invitationId: string | null;
  studentId: string | null;
  name: string | null;
  email: string;
  status: StudentApplicationListStatus;
  invitedAt: Date | null;
  invitationExpiresAt: Date | null;
  submittedAt: Date | null;
  correction: { requestedAt: Date; expiresAt: Date; completedAt: Date | null } | null;
}

@Service()
export class ListStudentApplicationsUseCase {
  constructor(
    @Inject(USER_REPOSITORY)
    private readonly users: Pick<UserRepository, "findById" | "findStudentAccountsByIds">,
    @Inject(STUDENT_REPOSITORY)
    private readonly students: Pick<StudentRepository, "findApplicationSummaries">,
    @Inject(INVITATION_REPOSITORY)
    private readonly invitations: Pick<InvitationRepository, "findStudentInvitations">,
    @Inject(STUDENT_APPLICATION_CORRECTION_REPOSITORY)
    private readonly corrections: StudentApplicationCorrectionSummaryReader,
  ) {}

  async execute({ coordinatorId, status, search, page = 1, limit = 20 }: ListStudentApplicationsInput) {
    await this.assertActiveCoordinator(coordinatorId);
    this.validateListOptions(page, limit, status);

    const items = await this.loadApplicationItems();
    const filtered = this.filterAndSortItems(items, status, search);

    return this.paginateItems(filtered, page, limit);
  }

  private async assertActiveCoordinator(coordinatorId: string): Promise<void> {
    const coordinator = await this.users.findById(new UniqueEntityId(coordinatorId));
    if (coordinator?.role !== UserRole.COORDINATOR || coordinator.status !== UserStatus.ACTIVE) {
      throw new UnauthorizedError("Apenas coordenadores ativos podem visualizar candidaturas");
    }
  }

  private validateListOptions(page: number, limit: number, status?: StudentApplicationListStatus): void {
    if (!Number.isSafeInteger(page) || page < 1 || !Number.isSafeInteger(limit) || limit < 1 || limit > 100) {
      throw new BadRequestError("Informe uma página válida e um limite entre 1 e 100");
    }
    if (status !== undefined && !ALLOWED_STATUSES.has(status)) {
      throw new BadRequestError("Status de candidatura inválido");
    }
  }

  private async loadApplicationItems(): Promise<StudentApplicationListItem[]> {
    const invitations = await this.invitations.findStudentInvitations();
    const applications = await this.students.findApplicationSummaries();
    const studentIds = applications.map(({ userId }) => userId);
    const [accounts, corrections] = await Promise.all([
      this.users.findStudentAccountsByIds(studentIds),
      this.corrections.findLatestByStudentIds(studentIds),
    ]);
    const now = new Date();
    const accountsById = new Map(accounts.map((account) => [account.id, account]));
    const correctionsById = new Map(corrections.map((correction) => [correction.studentId, correction]));
    const { invitationsByStudent, latestUnusedByEmail } = this.indexInvitations(invitations, now);

    const items: StudentApplicationListItem[] = [];
    for (const application of applications) {
      const account = accountsById.get(application.userId);
      if (!account) continue;

      const invitation = invitationsByStudent.get(application.userId);
      const correction = correctionsById.get(application.userId);
      latestUnusedByEmail.delete(account.email);
      if (invitation) latestUnusedByEmail.delete(invitation.email.value);

      items.push(this.createSubmittedApplicationItem(application, account, invitation, correction, now));
    }

    for (const invitation of latestUnusedByEmail.values()) {
      const invitationStatus = invitation.statusAt(now);
      if (invitationStatus === InvitationStatus.USED) continue;

      items.push({
        invitationId: invitation.id.toString(),
        studentId: null,
        name: null,
        email: invitation.email.value,
        status: INVITATION_DISPLAY_STATUS[invitationStatus],
        invitedAt: invitation.createdAt,
        invitationExpiresAt: invitation.expiresAt,
        submittedAt: null,
        correction: null,
      });
    }

    return items;
  }

  private indexInvitations(invitations: Invitation[], now: Date) {
    const invitationsByStudent = new Map<string, Invitation>();
    const latestUnusedByEmail = new Map<string, Invitation>();

    for (const invitation of invitations) {
      const studentId = invitation.userId?.toString();
      if (studentId) {
        invitationsByStudent.set(studentId, invitation);
      } else if (invitation.statusAt(now) !== InvitationStatus.USED) {
        const email = invitation.email.value;
        const current = latestUnusedByEmail.get(email);
        if (
          !current ||
          invitation.createdAt > current.createdAt ||
          (invitation.createdAt.getTime() === current.createdAt.getTime() &&
            invitation.id.toString() > current.id.toString())
        ) {
          latestUnusedByEmail.set(email, invitation);
        }
      }
    }

    return { invitationsByStudent, latestUnusedByEmail };
  }

  private createSubmittedApplicationItem(
    application: StudentApplicationSummary,
    account: StudentAccountSummary,
    invitation: Invitation | undefined,
    correction: StudentApplicationCorrectionSummary | undefined,
    now: Date,
  ): StudentApplicationListItem {
    const correctionExpired =
      application.approvalStatus === ApprovalStatus.CORRECTION_REQUESTED &&
      correction &&
      !correction.completedAt &&
      correction.expiresAt <= now;

    return {
      invitationId: invitation?.id.toString() ?? null,
      studentId: account.id,
      name: account.name,
      email: account.email,
      status: correctionExpired ? "CORRECTION_EXPIRED" : application.approvalStatus,
      invitedAt: invitation?.createdAt ?? null,
      invitationExpiresAt: invitation?.expiresAt ?? null,
      submittedAt: invitation?.usedAt ?? application.createdAt,
      correction: correction
        ? { requestedAt: correction.createdAt, expiresAt: correction.expiresAt, completedAt: correction.completedAt }
        : null,
    };
  }

  private filterAndSortItems(
    items: StudentApplicationListItem[],
    status?: StudentApplicationListStatus,
    search?: string,
  ): StudentApplicationListItem[] {
    const query = search?.trim().toLowerCase();
    const filtered = items.filter(
      (item) =>
        (!status || item.status === status) &&
        (!query || item.email.toLowerCase().includes(query) || item.name?.toLowerCase().includes(query)),
    );
    const direction = status === ApprovalStatus.PENDING ? 1 : -1;
    return filtered.sort(
      (first, second) =>
        direction * (this.getQueueTimestamp(first) - this.getQueueTimestamp(second)) ||
        first.email.localeCompare(second.email) ||
        (first.studentId ?? first.invitationId ?? "").localeCompare(second.studentId ?? second.invitationId ?? ""),
    );
  }

  private getQueueTimestamp(item: StudentApplicationListItem): number {
    return (item.correction?.completedAt ?? item.submittedAt ?? item.invitedAt)?.getTime() ?? 0;
  }

  private paginateItems(items: StudentApplicationListItem[], page: number, limit: number) {
    const offset = (page - 1) * limit;
    return {
      items: items.slice(offset, offset + limit),
      pagination: { page, limit, total: items.length, totalPages: Math.ceil(items.length / limit) },
    };
  }
}

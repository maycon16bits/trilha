import { ConflictError } from "../../domain/errors/conflict.error";
import { Invitation } from "../../domain/identity/entities/invitation.entity";
import { InvitationStatus, UserRole } from "../../domain/identity/enums";
import type { InvitationRepository } from "../../domain/identity/repositories/invitation.repository";
import type { UniqueEntityId } from "../../domain/shared/unique-entity-id";
import type { Email } from "../../domain/identity/value-objects";

function copy(invitation: Invitation, state = invitation): Invitation {
  return Invitation.restore(
    {
      role: invitation.role,
      email: invitation.email,
      phone: invitation.phone,
      tokenHash: invitation.tokenHash,
      encryptedToken: state.encryptedToken,
      invitedBy: invitation.invitedBy,
      expiresAt: invitation.expiresAt,
      usedAt: state.usedAt,
      revokedAt: state.revokedAt,
      userId: state.userId,
      createdAt: invitation.createdAt,
    },
    invitation.id,
  );
}

export class InMemoryInvitationRepository implements InvitationRepository {
  private readonly invitations = new Map<string, Invitation>();

  async findById(id: UniqueEntityId): Promise<Invitation | null> {
    const invitation = this.invitations.get(id.toString());
    return invitation ? copy(invitation) : null;
  }

  async replace(previous: Invitation, replacement: Invitation): Promise<void> {
    const snapshot = new Map(this.invitations);
    try {
      this.update(previous);
      this.insert(replacement);
    } catch (error) {
      this.invitations.clear();
      for (const [id, invitation] of snapshot) this.invitations.set(id, invitation);
      throw error;
    }
  }

  async findStudentInvitations(): Promise<Invitation[]> {
    return [...this.invitations.values()]
      .filter((invitation) => invitation.role === UserRole.STUDENT)
      .map((invitation) => copy(invitation));
  }

  async findTeacherInvitations(): Promise<Invitation[]> {
    return [...this.invitations.values()]
      .filter((invitation) => invitation.role === UserRole.TEACHER)
      .map((invitation) => copy(invitation));
  }

  async findByTokenHash(tokenHash: string): Promise<Invitation | null> {
    const invitation = [...this.invitations.values()].find((item) => item.tokenHash === tokenHash);
    return invitation ? copy(invitation) : null;
  }

  async findOpenByEmail(email: Email, now: Date): Promise<Invitation | null> {
    const invitation = [...this.invitations.values()].find(
      (item) => item.email.equals(email) && item.createdAt <= now && item.statusAt(now) === InvitationStatus.OPEN,
    );
    return invitation ? copy(invitation) : null;
  }

  async add(invitation: Invitation): Promise<void> {
    this.insert(invitation);
  }

  private insert(invitation: Invitation): void {
    const id = invitation.id.toString();
    const existing = [...this.invitations.values()];
    if (
      this.invitations.has(id) ||
      existing.some(
        (item) =>
          item.tokenHash === invitation.tokenHash || (item.userId !== null && invitation.userId?.equals(item.userId)),
      )
    ) {
      throw new ConflictError("Invitation already exists", "INVITATION_ALREADY_EXISTS");
    }

    if (
      !invitation.usedAt &&
      !invitation.revokedAt &&
      existing.some(
        (item) =>
          item.email.equals(invitation.email) &&
          !item.usedAt &&
          !item.revokedAt &&
          item.createdAt < invitation.expiresAt &&
          invitation.createdAt < item.expiresAt,
      )
    ) {
      throw new ConflictError("An open invitation already exists for this email", "INVITATION_ALREADY_OPEN");
    }

    this.invitations.set(id, copy(invitation));
  }

  async save(invitation: Invitation): Promise<void> {
    this.update(invitation);
  }

  private update(invitation: Invitation): void {
    const id = invitation.id.toString();
    const stored = this.invitations.get(id);
    if (
      !stored ||
      stored.usedAt ||
      stored.revokedAt ||
      stored.expiresAt <= (invitation.usedAt ?? invitation.revokedAt ?? new Date(0))
    ) {
      throw new ConflictError("Invitation is unavailable for update", "INVITATION_UPDATE_CONFLICT");
    }
    const userId = invitation.userId;
    if (userId && [...this.invitations.values()].some((item) => item.userId?.equals(userId))) {
      throw new ConflictError("Account is already linked to another invitation", "INVITATION_ALREADY_EXISTS");
    }
    this.invitations.set(id, copy(stored, invitation));
  }
}

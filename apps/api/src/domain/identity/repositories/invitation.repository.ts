import type { UniqueEntityId } from "../../shared/unique-entity-id";
import type { Invitation } from "../entities/invitation.entity";
import type { Email } from "../value-objects";

export interface InvitationRepository {
  findById(id: UniqueEntityId): Promise<Invitation | null>;
  replace(previous: Invitation, replacement: Invitation): Promise<void>;
  findStudentInvitations(): Promise<Invitation[]>;
  findTeacherInvitations(): Promise<Invitation[]>;
  findByTokenHash(tokenHash: string): Promise<Invitation | null>;
  findOpenByEmail(email: Email, now: Date): Promise<Invitation | null>;
  add(invitation: Invitation): Promise<void>;
  save(invitation: Invitation): Promise<void>;
}

import { randomBytes } from "node:crypto";
import { InvitationIssuer } from "../application/identity/invitations/invitation-issuer";
import { Invitation } from "../domain/identity/entities/invitation.entity";
import { StaffProfile, User } from "../domain/identity/entities";
import { UserRole } from "../domain/identity/enums";
import { Email, Phone } from "../domain/identity/value-objects";
import { UniqueEntityId } from "../domain/shared/unique-entity-id";
import { CryptoService } from "../infrastructure/security/crypto.service";
import { InvitationTokenCipherService } from "../infrastructure/security/invitation-token-cipher.service";
import { InMemoryInvitationRepository } from "./repositories/in-memory-invitation.repository";
import { InMemoryStaffProfileRepository } from "./repositories/in-memory-staff-profile.repository";
import { InMemoryUserRepository } from "./repositories/in-memory-user.repository";

export const unauthorizedInvitationActors = [
  [UserRole.STUDENT, false],
  [UserRole.TEACHER, false],
  [UserRole.COORDINATOR, true],
] as const;

export async function invitationFixture(role = UserRole.COORDINATOR, inactive = false) {
  const now = new Date();
  const users = new InMemoryUserRepository();
  const invitations = new InMemoryInvitationRepository();
  const crypto = new CryptoService();
  const cipher = new InvitationTokenCipherService("test", new Map([["test", randomBytes(32)]]));
  const coordinator = User.create(
    { name: "Coordenação", email: "coord@example.com", phone: "81999999999", role, passwordHash: "unused" },
    now,
  );
  if (inactive) coordinator.deactivate(now);
  await users.add(coordinator);
  const staff = StaffProfile.create({ userId: coordinator.id }, now);
  const staffProfiles = new InMemoryStaffProfileRepository();
  await staffProfiles.add(staff);
  const issuer = new InvitationIssuer(users, staffProfiles, invitations, crypto, cipher);
  async function seed(
    state: "open" | "used" | "revoked" | "expired" = "open",
    legacy = false,
    invitationRole = UserRole.STUDENT,
    email = "aluno@example.com",
  ) {
    const id = new UniqueEntityId();
    const token = crypto.generateToken();
    const invitation = Invitation.create(
      {
        role: invitationRole,
        email: Email.create(email),
        phone: Phone.create("81988888888"),
        tokenHash: crypto.hashToken(token),
        encryptedToken: legacy ? null : cipher.encrypt(token, id.toString()),
        invitedBy: staff.id,
        expiresAt: new Date(now.getTime() + (state === "expired" ? -1000 : 60000)),
      },
      new Date(now.getTime() - 2000),
      id,
    );
    if (state === "used") invitation.accept(new UniqueEntityId(), now);
    if (state === "revoked") invitation.revoke(now);
    await invitations.add(invitation);
    return { invitation, token, input: { coordinatorId: coordinator.id.toString(), invitationId: id.toString() } };
  }
  return { users, invitations, crypto, cipher, coordinator, staffProfiles, issuer, seed };
}

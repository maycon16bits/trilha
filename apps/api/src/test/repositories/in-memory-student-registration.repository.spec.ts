import { Invitation } from "../../domain/identity/entities/invitation.entity";
import { Student } from "../../domain/identity/entities/student.entity";
import { User } from "../../domain/identity/entities/user.entity";
import { EducationLevel, SchoolSituation, UserRole } from "../../domain/identity/enums";
import { UniqueEntityId } from "../../domain/shared/unique-entity-id";
import { InMemoryInvitationRepository } from "./in-memory-invitation.repository";
import { InMemoryStudentRegistrationRepository } from "./in-memory-student-registration.repository";
import { InMemoryUserRepository } from "./in-memory-user.repository";

async function setup() {
  const now = new Date("2026-12-08T12:00:00Z");
  const users = new InMemoryUserRepository();
  const invitations = new InMemoryInvitationRepository();
  const registrations = new InMemoryStudentRegistrationRepository(users, invitations);
  const user = User.create(
    {
      name: "Maria Silva",
      email: "maria@example.com",
      phone: "81999998888",
      role: UserRole.STUDENT,
      passwordHash: "password-hash",
    },
    now,
  );
  const student = Student.create(
    {
      userId: user.id,
      birthDate: new Date("2005-01-01"),
      educationLevel: EducationLevel.HIGH_SCHOOL_3,
      schoolName: "Escola Estadual",
      schoolSituation: SchoolSituation.STUDYING,
      emergencyContact: { name: "Joana Silva", relationship: "mãe", phone: "81988887777", isGuardian: true },
    },
    now,
  );
  const invitation = Invitation.create(
    {
      role: UserRole.STUDENT,
      email: user.email,
      phone: user.phone,
      tokenHash: "a".repeat(64),
      invitedBy: new UniqueEntityId(),
      expiresAt: new Date(now.getTime() + 60_000),
    },
    now,
  );
  await invitations.add(invitation);
  invitation.accept(user.id, now);
  return { users, invitations, registrations, user, student, invitation, now };
}

describe("InMemoryStudentRegistrationRepository", () => {
  it("persists the user, student and accepted invitation", async () => {
    const { users, invitations, registrations, user, student, invitation, now } = await setup();

    await registrations.save(user, student, invitation);

    await expect(users.findById(user.id)).resolves.toEqual(user);
    expect(registrations.findStudentById(user.id)).toEqual(student);
    await expect(invitations.findByTokenHash(invitation.tokenHash)).resolves.toMatchObject({
      userId: user.id,
      usedAt: now,
    });
  });

  it("undoes the new user when the invitation update conflicts", async () => {
    const { users, invitations, registrations, user, student, invitation, now } = await setup();
    const storedInvitation = await invitations.findByTokenHash(invitation.tokenHash);
    if (!storedInvitation) throw new Error("Expected a stored invitation");
    storedInvitation.revoke(now);
    await invitations.save(storedInvitation);

    await expect(registrations.save(user, student, invitation)).rejects.toMatchObject({
      code: "INVITATION_UPDATE_CONFLICT",
    });
    await expect(users.findById(user.id)).resolves.toBeNull();
    expect(registrations.findStudentById(student.id)).toBeNull();
    await expect(invitations.findByTokenHash(invitation.tokenHash)).resolves.toMatchObject({
      revokedAt: now,
      usedAt: null,
    });
  });

  it("preserves the existing account and open invitation when the user already exists", async () => {
    const { users, invitations, registrations, user, student, invitation } = await setup();
    await users.add(user);

    await expect(registrations.save(user, student, invitation)).rejects.toMatchObject({
      code: "USER_ALREADY_EXISTS",
    });
    await expect(users.findById(user.id)).resolves.toEqual(user);
    expect(registrations.findStudentById(student.id)).toBeNull();
    await expect(invitations.findByTokenHash(invitation.tokenHash)).resolves.toMatchObject({ usedAt: null });
  });
});

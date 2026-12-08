import { Invitation } from "../../../domain/identity/entities/invitation.entity";
import { User } from "../../../domain/identity/entities/user.entity";
import { ApprovalStatus, EducationLevel, SchoolSituation, UserRole, UserStatus } from "../../../domain/identity/enums";
import { Email, Phone } from "../../../domain/identity/value-objects";
import { UniqueEntityId } from "../../../domain/shared/unique-entity-id";
import { InMemoryInvitationRepository } from "../../../test/repositories/in-memory-invitation.repository";
import { InMemoryUserRepository } from "../../../test/repositories/in-memory-user.repository";
import { InMemoryStudentRegistrationRepository } from "../../../test/repositories/in-memory-student-registration.repository";
import { AcceptStudentInvitationUseCase } from "./accept-student-invitation.use-case";

const tokenHash = "a".repeat(64);
const input = {
  token: "invitation-token",
  name: "Maria Silva",
  password: "senha1234",
  birthDate: new Date("2005-01-01"),
  educationLevel: EducationLevel.HIGH_SCHOOL_3,
  schoolName: "Escola Estadual",
  schoolSituation: SchoolSituation.STUDYING,
  emergencyContact: { name: "Joana Silva", relationship: "mãe", phone: "81988887777", isGuardian: true },
};

function setup(role = UserRole.STUDENT) {
  const createdAt = new Date(Date.now() - 60_000);
  const invitation = Invitation.create(
    {
      role,
      email: Email.create("maria@example.com"),
      phone: Phone.create("81999998888"),
      tokenHash,
      invitedBy: new UniqueEntityId(),
      expiresAt: new Date(Date.now() + 60_000),
    },
    createdAt,
  );
  const invitations = new InMemoryInvitationRepository();
  const credentials = {
    hashToken: jest.fn(() => tokenHash),
    hashPassword: jest.fn(async () => "password-hash"),
  };
  const users = new InMemoryUserRepository();
  const registrations = new InMemoryStudentRegistrationRepository(users, invitations);
  const useCase = new AcceptStudentInvitationUseCase(invitations, credentials, users, registrations);
  return { invitations, invitation, credentials, users, registrations, useCase };
}

describe("AcceptStudentInvitationUseCase", () => {
  it("prepares an active account and pending student using the invitation details", async () => {
    const { invitations, invitation, credentials, users, registrations, useCase } = setup();
    await invitations.add(invitation);

    const result = await useCase.execute(input);

    expect(credentials.hashToken).toHaveBeenCalledWith(input.token);
    expect(credentials.hashPassword).toHaveBeenCalledWith(input.password);
    await expect(users.findByEmail(invitation.email)).resolves.toEqual(
      expect.objectContaining({
        email: invitation.email,
        phone: invitation.phone,
        role: UserRole.STUDENT,
        status: UserStatus.ACTIVE,
        passwordHash: "password-hash",
        id: new UniqueEntityId(result.userId),
      }),
    );
    expect(registrations.findStudentById(new UniqueEntityId(result.userId))).toEqual(
      expect.objectContaining({
        id: new UniqueEntityId(result.userId),
        approvalStatus: ApprovalStatus.PENDING,
        emergencyContact: expect.objectContaining({ name: "Joana Silva", isGuardian: true }),
      }),
    );
    await expect(invitations.findByTokenHash(tokenHash)).resolves.toMatchObject({
      usedAt: expect.any(Date),
      userId: new UniqueEntityId(result.userId),
    });
    expect(result.approvalStatus).toBe(ApprovalStatus.PENDING);
  });

  it.each([
    ["missing", "INVALID_INVITATION"],
    ["teacher", "INVALID_INVITATION"],
    ["used", "INVITATION_ALREADY_USED"],
    ["revoked", "INVITATION_REVOKED"],
    ["expired", "INVITATION_EXPIRED"],
  ])("rejects a %s invitation before hashing the password", async (state, code) => {
    const { invitations, invitation, credentials, users, useCase } = setup(
      state === "teacher" ? UserRole.TEACHER : UserRole.STUDENT,
    );
    if (state === "used") invitation.accept(new UniqueEntityId(), new Date());
    if (state === "revoked") invitation.revoke(new Date());
    if (state === "expired") jest.useFakeTimers({ now: invitation.expiresAt });
    try {
      if (state !== "missing") await invitations.add(invitation);
      await expect(useCase.execute(input)).rejects.toMatchObject({ code });
      expect(credentials.hashPassword).not.toHaveBeenCalled();
      await expect(users.findByEmail(invitation.email)).resolves.toBeNull();
    } finally {
      jest.useRealTimers();
    }
  });

  it("rejects an email with an existing account before persisting the student", async () => {
    const { invitations, invitation, users, registrations, useCase } = setup();
    await invitations.add(invitation);
    const existingUser = User.create(
      {
        name: "Existing user",
        email: invitation.email.value,
        phone: invitation.phone.value,
        passwordHash: "existing-hash",
        role: UserRole.STUDENT,
      },
      new Date(),
    );
    await users.add(existingUser);

    await expect(useCase.execute(input)).rejects.toMatchObject({ code: "USER_EMAIL_ALREADY_EXISTS" });
    await expect(users.findByEmail(invitation.email)).resolves.toEqual(existingUser);
    expect(registrations.findStudentById(existingUser.id)).toBeNull();
    await expect(invitations.findByTokenHash(tokenHash)).resolves.toMatchObject({ usedAt: null });
  });

  it("does not persist an invalid form", async () => {
    const { invitations, invitation, users, useCase } = setup();
    await invitations.add(invitation);

    await expect(useCase.execute({ ...input, schoolName: "" })).rejects.toThrow();
    await expect(users.findByEmail(invitation.email)).resolves.toBeNull();
  });
});

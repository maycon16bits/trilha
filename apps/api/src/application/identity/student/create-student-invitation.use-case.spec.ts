import { StaffProfile, User } from "../../../domain/identity/entities";
import { UserRole } from "../../../domain/identity/enums";
import { InMemoryInvitationRepository } from "../../../test/repositories/in-memory-invitation.repository";
import { InMemoryUserRepository } from "../../../test/repositories/in-memory-user.repository";
import { InvitationIssuer } from "../invitations/invitation-issuer";
import { CreateStudentInvitationUseCase } from "./create-student-invitation.use-case";

const NOW = new Date("2026-12-07T12:00:00.000Z");
const TOKEN = "raw-token";
const TOKEN_HASH = "a".repeat(64);

async function setup(role = UserRole.COORDINATOR) {
  const users = new InMemoryUserRepository();
  const invitations = new InMemoryInvitationRepository();
  const coordinator = User.create(
    {
      name: "Maria Souza",
      email: "maria@exemplo.com",
      phone: "81999999999",
      passwordHash: "password-hash",
      role,
    },
    NOW,
  );
  await users.add(coordinator);

  const profile = StaffProfile.create({ userId: coordinator.id }, NOW);
  const staffProfiles = {
    findById: jest.fn(async () => profile),
  };
  const tokens = {
    generateToken: jest.fn(() => TOKEN),
    hashToken: jest.fn(() => TOKEN_HASH),
  };
  const cipher = { encrypt: jest.fn(() => "encrypted-token"), decrypt: jest.fn() };
  const issuer = new InvitationIssuer(users, staffProfiles, invitations, tokens, cipher);
  const useCase = new CreateStudentInvitationUseCase(issuer);
  const input = { coordinatorId: coordinator.id.toString(), email: " ALUNO@EXEMPLO.COM ", phone: "(81) 98888-8888" };

  return { input, useCase, invitations, tokens };
}

describe("CreateStudentInvitationUseCase", () => {
  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(NOW);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("stores a student invitation with the token hash and returns the raw token", async () => {
    const { input, useCase, invitations, tokens } = await setup();

    const result = await useCase.execute(input);
    const stored = await invitations.findByTokenHash(TOKEN_HASH);

    expect(tokens.hashToken).toHaveBeenCalledWith(TOKEN);
    expect(stored?.encryptedToken).toBe("encrypted-token");
    expect(stored?.toJSON()).toMatchObject({
      id: result.invitationId,
      role: UserRole.STUDENT,
      email: "aluno@exemplo.com",
      invitedBy: input.coordinatorId,
      userId: null,
    });
    expect(await invitations.findByTokenHash(TOKEN)).toBeNull();
    expect(result.token).toBe(TOKEN);
    expect(result.expiresAt).toEqual(new Date("2026-12-14T12:00:00.000Z"));
  });

  it("rejects an actor outside the coordination", async () => {
    const { input, useCase } = await setup(UserRole.TEACHER);

    await expect(useCase.execute(input)).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });

  it("rejects an email already linked to an account", async () => {
    const { input, useCase } = await setup();

    await expect(useCase.execute({ ...input, email: "maria@exemplo.com" })).rejects.toMatchObject({
      code: "USER_EMAIL_ALREADY_EXISTS",
    });
  });

  it("rejects a second open invitation for the same email", async () => {
    const { input, useCase } = await setup();
    await useCase.execute(input);

    await expect(useCase.execute(input)).rejects.toMatchObject({ code: "INVITATION_ALREADY_OPEN" });
  });
});

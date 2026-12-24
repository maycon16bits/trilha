import { ConflictError } from "../../../domain/errors/conflict.error";
import { User } from "../../../domain/identity/entities";
import { UserRole, UserStatus } from "../../../domain/identity/enums";
import { UniqueEntityId } from "../../../domain/shared/unique-entity-id";
import { invitationFixture } from "../../../test/invitation-fixture";
import { InMemoryTeacherRegistrationRepository } from "../../../test/repositories/in-memory-teacher-registration.repository";
import { AcceptTeacherInvitationUseCase } from "./accept-teacher-invitation.use-case";

describe("AcceptTeacherInvitationUseCase", () => {
  async function setup(
    state: "open" | "expired" | "used" | "revoked" = "open",
    role = UserRole.TEACHER,
    legacy = false,
  ) {
    const f = await invitationFixture();
    const { token, invitation } = await f.seed(state, legacy, role, "teacher@example.com");
    const registrations = new InMemoryTeacherRegistrationRepository(f.users, f.staffProfiles, f.invitations);
    const credentials = {
      hashToken: jest.fn((raw: string) => f.crypto.hashToken(raw)),
      hashPassword: jest.fn(async (_password: string) => "password-hash"),
    };
    const useCase = new AcceptTeacherInvitationUseCase(f.invitations, credentials, f.users, registrations);
    const input = { token, name: "  Ana Silva  ", password: "Senha1234" };
    return { ...f, invitation, registrations, credentials, useCase, input };
  }

  it.each([false, true])("creates an active teacher and consumes the invitation (legacy: %s)", async (legacy) => {
    const f = await setup("open", UserRole.TEACHER, legacy);
    const result = await f.useCase.execute(f.input);
    const id = new UniqueEntityId(result.userId);

    expect(result).toEqual({ userId: id.toString(), role: UserRole.TEACHER, status: UserStatus.ACTIVE });
    expect(f.credentials.hashToken).toHaveBeenCalledWith(f.input.token);
    expect(f.credentials.hashPassword).toHaveBeenCalledWith(f.input.password);
    expect(await f.users.findById(id)).toMatchObject({
      name: "Ana Silva",
      email: f.invitation.email,
      phone: f.invitation.phone,
      role: UserRole.TEACHER,
      status: UserStatus.ACTIVE,
      passwordHash: "password-hash",
    });
    expect((await f.staffProfiles.findById(id))?.toJSON()).toEqual({
      id: result.userId,
      qualification: null,
      hiredAt: null,
      createdAt: expect.any(Date),
      updatedAt: expect.any(Date),
    });
    expect(await f.invitations.findByTokenHash(f.invitation.tokenHash)).toMatchObject({
      userId: id,
      usedAt: expect.any(Date),
      encryptedToken: null,
    });
    await expect(f.useCase.execute(f.input)).rejects.toMatchObject({ code: "INVITATION_ALREADY_USED" });
    expect(f.credentials.hashPassword).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["open", UserRole.STUDENT, "INVALID_INVITATION"],
    ["used", UserRole.TEACHER, "INVITATION_ALREADY_USED"],
    ["revoked", UserRole.TEACHER, "INVITATION_REVOKED"],
    ["expired", UserRole.TEACHER, "INVITATION_EXPIRED"],
  ] as const)("rejects a %s %s invitation before hashing the password", async (state, role, code) => {
    const f = await setup(state, role);
    await expect(f.useCase.execute(f.input)).rejects.toMatchObject({ code });
    expect(f.credentials.hashPassword).not.toHaveBeenCalled();
    expect(await f.users.findByEmail(f.invitation.email)).toBeNull();
    expect(await f.invitations.findById(f.invitation.id)).toStrictEqual(f.invitation);
  });

  it("rejects an unknown token before hashing the password", async () => {
    const f = await setup();
    await expect(f.useCase.execute({ ...f.input, token: "unknown" })).rejects.toMatchObject({
      code: "INVALID_INVITATION",
    });
    expect(f.credentials.hashPassword).not.toHaveBeenCalled();
  });

  it.each([
    [{ password: "short1" }, "WEAK_PASSWORD"],
    [{ password: "onlyletters" }, "WEAK_PASSWORD"],
    [{ password: "12345678" }, "WEAK_PASSWORD"],
    [{ password: "spaces 123" }, "WEAK_PASSWORD"],
    [{ password: "a".repeat(72) + "1" }, "WEAK_PASSWORD"],
    [{ name: "    " }, "INVALID_USER"],
    [{ name: "a".repeat(151) }, "INVALID_USER"],
  ] as const)("preserves the invitation on invalid input %j", async (change, code) => {
    const f = await setup();
    await expect(f.useCase.execute({ ...f.input, ...change })).rejects.toMatchObject({ code });
    expect(await f.invitations.findById(f.invitation.id)).toStrictEqual(f.invitation);
    expect(await f.users.findByEmail(f.invitation.email)).toBeNull();
  });

  it("refuses a duplicate email without changing the existing account", async () => {
    const f = await setup();
    const existing = User.create(
      {
        name: "Existing User",
        email: f.invitation.email.value,
        phone: "81977777777",
        role: UserRole.STUDENT,
        passwordHash: "old-hash",
      },
      new Date(),
    );
    await f.users.add(existing);
    await expect(f.useCase.execute(f.input)).rejects.toMatchObject({ code: "USER_EMAIL_ALREADY_EXISTS" });
    expect(await f.users.findByEmail(existing.email)).toStrictEqual(existing);
    expect(await f.staffProfiles.findById(existing.id)).toBeNull();
    expect(await f.invitations.findById(f.invitation.id)).toStrictEqual(f.invitation);
  });

  it("treats a concurrent user insert as an email conflict", async () => {
    const f = await setup();
    jest.spyOn(f.registrations, "save").mockRejectedValueOnce(new ConflictError("Duplicate", "USER_ALREADY_EXISTS"));
    await expect(f.useCase.execute(f.input)).rejects.toMatchObject({ code: "USER_EMAIL_ALREADY_EXISTS" });
    expect(await f.invitations.findById(f.invitation.id)).toStrictEqual(f.invitation);
  });

  it("detects revocation during password hashing before attempting to persist the registration", async () => {
    const f = await setup();
    const save = jest.spyOn(f.registrations, "save");
    f.credentials.hashPassword.mockImplementationOnce(async () => {
      f.invitation.revoke(new Date());
      await f.invitations.save(f.invitation);
      return "password-hash";
    });
    await expect(f.useCase.execute(f.input)).rejects.toMatchObject({ code: "INVITATION_REVOKED" });
    expect(save).not.toHaveBeenCalled();
    expect(await f.users.findByEmail(f.invitation.email)).toBeNull();
  });

  it("rejects expiration at the exact deadline during password hashing", async () => {
    const f = await setup();
    jest.useFakeTimers();
    try {
      f.credentials.hashPassword.mockImplementationOnce(async () => {
        jest.setSystemTime(f.invitation.expiresAt);
        return "password-hash";
      });
      await expect(f.useCase.execute(f.input)).rejects.toMatchObject({ code: "INVITATION_EXPIRED" });
      expect(await f.users.findByEmail(f.invitation.email)).toBeNull();
    } finally {
      jest.useRealTimers();
    }
  });

  it("allows retry with the same token after a failed profile insert", async () => {
    const f = await setup();
    jest.spyOn(f.staffProfiles, "add").mockRejectedValueOnce(new Error("Profile insert failed"));
    await expect(f.useCase.execute(f.input)).rejects.toThrow("Profile insert failed");
    expect(await f.users.findByEmail(f.invitation.email)).toBeNull();
    expect(await f.invitations.findById(f.invitation.id)).toStrictEqual(f.invitation);
    await expect(f.useCase.execute(f.input)).resolves.toMatchObject({ role: UserRole.TEACHER });
  });
});

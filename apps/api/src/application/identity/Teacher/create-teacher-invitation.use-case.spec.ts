import { UserRole } from "../../../domain/identity/enums";
import { Email } from "../../../domain/identity/value-objects";
import { UniqueEntityId } from "../../../domain/shared/unique-entity-id";
import { invitationFixture, unauthorizedInvitationActors } from "../../../test/invitation-fixture";
import { SEVEN_DAYS_IN_MS } from "../../tokens";
import { CreateTeacherInvitationUseCase } from "./create-teacher-invitation.use-case";

describe("CreateTeacherInvitationUseCase", () => {
  async function setup(role = UserRole.COORDINATOR, inactive = false) {
    const f = await invitationFixture(role, inactive);
    const input = {
      coordinatorId: f.coordinator.id.toString(),
      email: " TEACHER@EXAMPLE.COM ",
      phone: "(81) 98888-8888",
    };
    return { ...f, input, useCase: new CreateTeacherInvitationUseCase(f.issuer) };
  }

  it("issues a recoverable teacher invitation without creating an account", async () => {
    const { useCase, input, invitations, users, crypto, cipher } = await setup();
    const result = await useCase.execute(input);
    const stored = await invitations.findByTokenHash(crypto.hashToken(result.token));
    expect(stored?.toJSON()).toMatchObject({
      id: result.invitationId,
      role: UserRole.TEACHER,
      email: "teacher@example.com",
      phone: "81988888888",
      invitedBy: input.coordinatorId,
      userId: null,
      revokedAt: null,
      usedAt: null,
      expiresAt: result.expiresAt,
    });
    expect(stored?.tokenHash).toBe(crypto.hashToken(result.token));
    expect(stored?.encryptedToken).not.toBe(result.token);
    expect(stored?.encryptedToken).toEqual(expect.any(String));
    expect(cipher.decrypt(stored!.encryptedToken!, result.invitationId)).toBe(result.token);
    expect(result.expiresAt.getTime() - stored!.createdAt.getTime()).toBe(SEVEN_DAYS_IN_MS);
    expect(await users.findByEmail(Email.create(input.email))).toBeNull();
    expect(await invitations.findStudentInvitations()).toEqual([]);
  });

  it.each(unauthorizedInvitationActors)("rejects %s (inactive: %s)", async (role, inactive) => {
    const f = await setup(role, inactive);
    await expect(f.useCase.execute(f.input)).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    expect(await f.invitations.findTeacherInvitations()).toEqual([]);
  });

  it("requires both an existing coordinator and a staff profile", async () => {
    const f = await setup();
    const missing = { ...f.input, coordinatorId: new UniqueEntityId().toString() };
    await expect(f.useCase.execute(missing)).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    jest.spyOn(f.staffProfiles, "findById").mockResolvedValue(null);
    await expect(f.useCase.execute(f.input)).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    expect(await f.invitations.findTeacherInvitations()).toEqual([]);
  });

  it("rejects a normalized email already linked to an account", async () => {
    const { useCase, input, coordinator } = await setup();
    await expect(useCase.execute({ ...input, email: coordinator.email.value.toUpperCase() })).rejects.toMatchObject({
      code: "USER_EMAIL_ALREADY_EXISTS",
    });
  });

  it.each([UserRole.TEACHER, UserRole.STUDENT])("rejects an open %s invitation for the same email", async (role) => {
    const f = await setup();
    await f.seed("open", false, role, "teacher@example.com");
    await expect(f.useCase.execute(f.input)).rejects.toMatchObject({ code: "INVITATION_ALREADY_OPEN" });
  });

  it.each(["revoked", "expired"] as const)("allows a new invitation when the old one is %s", async (state) => {
    const f = await setup();
    const { token } = await f.seed(state, false, UserRole.TEACHER, "teacher@example.com");
    const created = await f.useCase.execute(f.input);
    expect(created.token).not.toBe(token);
    expect((await f.invitations.findOpenByEmail(Email.create(f.input.email), new Date()))?.id.toString()).toBe(
      created.invitationId,
    );
  });

  it.each([
    [{ email: "invalid" }, "INVALID_EMAIL"],
    [{ phone: "1234" }, "INVALID_PHONE"],
  ] as const)("rejects invalid contacts %j", async (change, code) => {
    const f = await setup();
    await expect(f.useCase.execute({ ...f.input, ...change })).rejects.toMatchObject({ code });
    expect(await f.invitations.findTeacherInvitations()).toEqual([]);
  });
});

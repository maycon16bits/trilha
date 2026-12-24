import { InvitationStatus, UserRole } from "../../../domain/identity/enums";
import { invitationFixture, unauthorizedInvitationActors } from "../../../test/invitation-fixture";
import { RevokeTeacherInvitationUseCase } from "./revoke-teacher-invitation.use-case";

describe("RevokeTeacherInvitationUseCase", () => {
  async function setup(role = UserRole.COORDINATOR, inactive = false) {
    const f = await invitationFixture(role, inactive);
    return { ...f, useCase: new RevokeTeacherInvitationUseCase(f.users, f.invitations) };
  }

  it("deletes the encrypted token and frees the email without creating a replacement", async () => {
    const { useCase, invitations, seed } = await setup();
    const { input, invitation } = await seed("open", false, UserRole.TEACHER);
    const result = await useCase.execute(input);
    expect(result).toEqual({
      invitationId: input.invitationId,
      status: InvitationStatus.REVOKED,
      revokedAt: expect.any(Date),
    });
    const stored = await invitations.findById(invitation.id);
    expect(stored?.revokedAt).toEqual(result.revokedAt);
    expect(stored?.encryptedToken).toBeNull();
    expect(stored?.tokenHash).toBe(invitation.tokenHash);
    expect(await invitations.findOpenByEmail(invitation.email, new Date())).toBeNull();
    expect(await invitations.findTeacherInvitations()).toHaveLength(1);
  });

  it.each([
    ["used", "INVITATION_ALREADY_USED"],
    ["revoked", "INVITATION_REVOKED"],
    ["expired", "INVITATION_EXPIRED"],
  ] as const)("rejects a %s invitation", async (state, code) => {
    const { useCase, invitations, seed } = await setup();
    const { input, invitation } = await seed(state, false, UserRole.TEACHER);
    await expect(useCase.execute(input)).rejects.toMatchObject({ code });
    expect(await invitations.findById(invitation.id)).toStrictEqual(invitation);
  });

  it("does not revoke a student invitation", async () => {
    const { useCase, seed, invitations } = await setup();
    const { input, invitation } = await seed();
    await expect(useCase.execute(input)).rejects.toMatchObject({ code: "INVITATION_NOT_FOUND" });
    expect(await invitations.findById(invitation.id)).toStrictEqual(invitation);
  });

  it.each(unauthorizedInvitationActors)("rejects %s (inactive: %s)", async (role, inactive) => {
    const { useCase, seed, invitations } = await setup(role, inactive);
    const { input, invitation } = await seed("open", false, UserRole.TEACHER);
    await expect(useCase.execute(input)).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    expect(await invitations.findById(invitation.id)).toStrictEqual(invitation);
  });
});

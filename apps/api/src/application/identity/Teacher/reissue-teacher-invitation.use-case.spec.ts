import { User } from "../../../domain/identity/entities";
import { UserRole } from "../../../domain/identity/enums";
import { invitationFixture, unauthorizedInvitationActors } from "../../../test/invitation-fixture";
import { ReissueTeacherInvitationUseCase } from "./reissue-teacher-invitation.use-case";

describe("ReissueTeacherInvitationUseCase", () => {
  async function setup(role = UserRole.COORDINATOR, inactive = false) {
    const f = await invitationFixture(role, inactive);
    return { ...f, useCase: new ReissueTeacherInvitationUseCase(f.issuer) };
  }

  it("replaces only the unrecoverable invitation, preserving role and contacts", async () => {
    const { seed, useCase, invitations, crypto, cipher } = await setup();
    const { input, token, invitation } = await seed("open", true, UserRole.TEACHER);
    const result = await useCase.execute(input);
    expect(result.token).not.toBe(token);
    expect(result.invitationId).not.toBe(input.invitationId);
    expect((await invitations.findById(invitation.id))?.revokedAt).toEqual(expect.any(Date));
    const next = await invitations.findOpenByEmail(invitation.email, new Date());
    expect(next?.toJSON()).toMatchObject({
      id: result.invitationId,
      email: invitation.email.value,
      phone: invitation.phone.value,
      role: UserRole.TEACHER,
      invitedBy: input.coordinatorId,
      expiresAt: result.expiresAt,
    });
    expect(next?.tokenHash).toBe(crypto.hashToken(result.token));
    expect(cipher.decrypt(next!.encryptedToken!, result.invitationId)).toBe(result.token);
  });

  it("rejects a recoverable link without revoking it", async () => {
    const { seed, useCase, invitations } = await setup();
    const { input, invitation } = await seed("open", false, UserRole.TEACHER);
    await expect(useCase.execute(input)).rejects.toMatchObject({ code: "INVITATION_LINK_AVAILABLE" });
    expect(await invitations.findById(invitation.id)).toStrictEqual(invitation);
  });

  it("rejects a student invitation", async () => {
    const { seed, useCase } = await setup();
    const { input } = await seed("open", true);
    await expect(useCase.execute(input)).rejects.toMatchObject({ code: "INVITATION_NOT_FOUND" });
  });

  it("refuses to reissue if the email already has an account", async () => {
    const { seed, useCase, users, invitations } = await setup();
    const { input, invitation } = await seed("open", true, UserRole.TEACHER);
    await users.add(
      User.create(
        {
          name: "Test User",
          email: invitation.email.value,
          phone: invitation.phone.value,
          role: UserRole.TEACHER,
          passwordHash: "unused",
        },
        new Date(),
      ),
    );
    await expect(useCase.execute(input)).rejects.toMatchObject({ code: "USER_EMAIL_ALREADY_EXISTS" });
    expect(await invitations.findById(invitation.id)).toStrictEqual(invitation);
  });

  it.each([
    ["used", "INVITATION_ALREADY_USED"],
    ["revoked", "INVITATION_REVOKED"],
    ["expired", "INVITATION_EXPIRED"],
  ] as const)("rejects a %s invitation", async (state, code) => {
    const { seed, useCase } = await setup();
    const { input } = await seed(state, true, UserRole.TEACHER);
    await expect(useCase.execute(input)).rejects.toMatchObject({ code });
  });

  it("rolls back the revocation when inserting a duplicate token hash", async () => {
    const { seed, useCase, crypto, invitations } = await setup();
    const { input, token, invitation } = await seed("open", true, UserRole.TEACHER);
    jest.spyOn(crypto, "generateToken").mockReturnValueOnce(token);
    await expect(useCase.execute(input)).rejects.toMatchObject({ code: "INVITATION_ALREADY_EXISTS" });
    expect(await invitations.findById(invitation.id)).toStrictEqual(invitation);
  });

  it("creates only one replacement under concurrent requests", async () => {
    const { seed, useCase, invitations } = await setup();
    const { input } = await seed("open", true, UserRole.TEACHER);
    const results = await Promise.allSettled([useCase.execute(input), useCase.execute(input)]);
    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(await invitations.findTeacherInvitations()).toHaveLength(2);
  });

  it.each(unauthorizedInvitationActors)("rejects %s (inactive: %s)", async (role, inactive) => {
    const { useCase, seed } = await setup(role, inactive);
    const { input } = await seed("open", true, UserRole.TEACHER);
    await expect(useCase.execute(input)).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });
});

import { InvitationStatus, UserRole } from "../../../domain/identity/enums";
import { UniqueEntityId } from "../../../domain/shared/unique-entity-id";
import { invitationFixture, unauthorizedInvitationActors } from "../../../test/invitation-fixture";
import { ViewTeacherInvitationUseCase } from "./view-teacher-invitation.use-case";

describe("ViewTeacherInvitationUseCase", () => {
  async function setup(role = UserRole.COORDINATOR, inactive = false) {
    const f = await invitationFixture(role, inactive);
    return { ...f, useCase: new ViewTeacherInvitationUseCase(f.users, f.invitations, f.cipher, f.crypto) };
  }

  it("recovers the original link without extending the expiration date", async () => {
    const { useCase, seed, invitations } = await setup();
    const { input, token, invitation } = await seed("open", false, UserRole.TEACHER);
    const details = await useCase.execute(input);
    expect(details).toEqual({
      invitationId: input.invitationId,
      email: invitation.email.value,
      phone: invitation.phone.value,
      status: InvitationStatus.OPEN,
      createdAt: invitation.createdAt,
      expiresAt: invitation.expiresAt,
      linkStatus: "AVAILABLE",
      token,
    });
    expect(await useCase.execute(input)).toEqual(details);
    expect(await invitations.findById(invitation.id)).toStrictEqual(invitation);
  });

  it.each(["used", "revoked", "expired"] as const)("hides the token when %s", async (state) => {
    const { useCase, seed } = await setup();
    const { input } = await seed(state, false, UserRole.TEACHER);
    expect(await useCase.execute(input)).toMatchObject({
      status: state.toUpperCase(),
      linkStatus: "CLOSED",
      token: null,
    });
  });

  it("does not return a token that fails hash validation", async () => {
    const { useCase, seed, cipher } = await setup();
    const { input } = await seed("open", false, UserRole.TEACHER);
    jest.spyOn(cipher, "decrypt").mockReturnValue("unrelated");
    expect(await useCase.execute(input)).toMatchObject({ linkStatus: "UNRECOVERABLE", token: null });
  });

  it("treats a student invitation like a missing invitation", async () => {
    const { useCase, seed } = await setup();
    const { input } = await seed();
    for (const invitationId of [input.invitationId, new UniqueEntityId().toString()]) {
      await expect(useCase.execute({ ...input, invitationId })).rejects.toMatchObject({ code: "INVITATION_NOT_FOUND" });
    }
  });

  it.each(unauthorizedInvitationActors)("rejects %s (inactive: %s)", async (role, inactive) => {
    const { useCase, seed } = await setup(role, inactive);
    const { input } = await seed("open", false, UserRole.TEACHER);
    await expect(useCase.execute(input)).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });
});

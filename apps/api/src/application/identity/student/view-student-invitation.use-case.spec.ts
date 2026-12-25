import { UserRole } from "../../../domain/identity/enums";
import { UniqueEntityId } from "../../../domain/shared/unique-entity-id";
import { invitationFixture } from "../../../test/invitation-fixture";
import { ViewStudentInvitationUseCase } from "./view-student-invitation.use-case";

describe("ViewStudentInvitationUseCase", () => {
  it("recovers the original token without changing the deadline", async () => {
    const f = await invitationFixture();
    const { input, token, invitation } = await f.seed();
    const useCase = new ViewStudentInvitationUseCase(f.users, f.invitations, f.cipher, f.crypto);
    const result = await useCase.execute(input);
    expect(result).toEqual({
      invitationId: input.invitationId,
      email: invitation.email.value,
      phone: invitation.phone.value,
      createdAt: invitation.createdAt,
      expiresAt: invitation.expiresAt,
      status: "AWAITING_SUBMISSION",
      token,
      linkStatus: "AVAILABLE",
    });
    expect(await useCase.execute(input)).toEqual(result);
    expect(await f.invitations.findById(invitation.id)).toMatchObject({ tokenHash: invitation.tokenHash });
  });

  it.each(["used", "revoked", "expired"] as const)("does not reveal the token when %s", async (state) => {
    const f = await invitationFixture();
    const { input } = await f.seed(state);
    const useCase = new ViewStudentInvitationUseCase(f.users, f.invitations, f.cipher, f.crypto);
    expect(await useCase.execute(input)).toMatchObject({
      token: null,
      linkStatus: "CLOSED",
      status: state.toUpperCase(),
    });
  });

  it("marks a legacy link unrecoverable without replacing it", async () => {
    const f = await invitationFixture();
    const { input, invitation } = await f.seed("open", true);
    expect(
      await new ViewStudentInvitationUseCase(f.users, f.invitations, f.cipher, f.crypto).execute(input),
    ).toMatchObject({ token: null, linkStatus: "UNRECOVERABLE" });
    expect(await f.invitations.findOpenByEmail(invitation.email, new Date())).not.toBeNull();
  });

  it.each([
    [UserRole.STUDENT, false],
    [UserRole.COORDINATOR, true],
  ] as const)("rejects unauthorized users", async (role, inactive) => {
    const f = await invitationFixture(role, inactive);
    const { input } = await f.seed();
    await expect(
      new ViewStudentInvitationUseCase(f.users, f.invitations, f.cipher, f.crypto).execute(input),
    ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });

  it("rejects a missing invitation", async () => {
    const f = await invitationFixture();
    await expect(
      new ViewStudentInvitationUseCase(f.users, f.invitations, f.cipher, f.crypto).execute({
        coordinatorId: f.coordinator.id.toString(),
        invitationId: new UniqueEntityId().toString(),
      }),
    ).rejects.toMatchObject({ code: "INVITATION_NOT_FOUND" });
  });
});

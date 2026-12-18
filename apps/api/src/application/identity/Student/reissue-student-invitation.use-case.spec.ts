import { UserRole } from "../../../domain/identity/enums";
import { invitationFixture } from "../../../test/invitation-fixture";
import { ReissueStudentInvitationUseCase } from "./reissue-student-invitation.use-case";
import { ViewStudentInvitationUseCase } from "./view-student-invitation.use-case";

describe("ReissueStudentInvitationUseCase", () => {
  async function setup(role = UserRole.COORDINATOR, inactive = false) {
    const f = await invitationFixture(role, inactive);
    return {
      ...f,
      useCase: new ReissueStudentInvitationUseCase(f.users, f.staffProfiles, f.invitations, f.crypto, f.cipher),
    };
  }
  it("revokes the old token and creates only one recoverable open invitation", async () => {
    const f = await setup();
    const { input, token, invitation } = await f.seed("open", true);
    const result = await f.useCase.execute(input);
    expect(result.token).not.toBe(token);
    expect((await f.invitations.findByTokenHash(invitation.tokenHash))?.revokedAt).not.toBeNull();
    expect((await f.invitations.findOpenByEmail(invitation.email, new Date()))?.id.toString()).toBe(
      result.invitationId,
    );
    expect(
      await new ViewStudentInvitationUseCase(f.users, f.invitations, f.cipher, f.crypto).execute({
        ...input,
        invitationId: result.invitationId,
      }),
    ).toMatchObject({ token: result.token, phone: invitation.phone.value });
    await expect(f.useCase.execute(input)).rejects.toMatchObject({ code: "INVITATION_REVOKED" });
  });
  it("rejects reissue when the original token is available", async () => {
    const f = await setup();
    const { input } = await f.seed();
    await expect(f.useCase.execute(input)).rejects.toMatchObject({ code: "INVITATION_LINK_AVAILABLE" });
  });
  it.each(["used", "revoked", "expired"] as const)("rejects a %s invitation", async (state) => {
    const f = await setup();
    const { input } = await f.seed(state, true);
    await expect(f.useCase.execute(input)).rejects.toBeDefined();
  });
  it.each([
    [UserRole.STUDENT, false],
    [UserRole.COORDINATOR, true],
  ] as const)("rejects unauthorized actors", async (role, inactive) => {
    const f = await setup(role, inactive);
    const { input } = await f.seed("open", true);
    await expect(f.useCase.execute(input)).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });
  it("allows only one concurrent reissue", async () => {
    const f = await setup();
    const { input } = await f.seed("open", true);
    const results = await Promise.allSettled([f.useCase.execute(input), f.useCase.execute(input)]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  });
});

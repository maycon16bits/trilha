import { UserRole } from "../../../domain/identity/enums";
import { invitationFixture } from "../../../test/invitation-fixture";
import { GetTeacherInvitationContactsUseCase } from "./get-teacher-invitation-contacts.use-case";

describe("GetTeacherInvitationContactsUseCase", () => {
  const invalid = { code: "INVALID_INVITATION", message: "Convite inválido" };

  async function setup() {
    const f = await invitationFixture();
    return { ...f, useCase: new GetTeacherInvitationContactsUseCase(f.invitations, f.crypto) };
  }

  it.each([false, true])("returns only contacts without consuming the invitation (legacy: %s)", async (legacy) => {
    const { useCase, invitations, seed } = await setup();
    const { token, invitation } = await seed("open", legacy, UserRole.TEACHER);
    const lookup = jest.spyOn(invitations, "findByTokenHash");
    const contacts = { email: invitation.email.value, phone: invitation.phone.value };
    await expect(useCase.execute({ token })).resolves.toStrictEqual(contacts);
    expect(lookup).toHaveBeenCalledWith(invitation.tokenHash);
    await expect(useCase.execute({ token })).resolves.toStrictEqual(contacts);
    expect(await invitations.findById(invitation.id)).toStrictEqual(invitation);
  });

  it("rejects student and unknown tokens with the same error", async () => {
    const { seed, useCase } = await setup();
    const { token } = await seed();
    await expect(useCase.execute({ token })).rejects.toMatchObject(invalid);
    await expect(useCase.execute({ token: "unknown" })).rejects.toMatchObject(invalid);
  });

  it.each(["used", "expired", "revoked"] as const)("does not disclose the %s state", async (state) => {
    const { seed, useCase } = await setup();
    const { token } = await seed(state, false, UserRole.TEACHER);
    await expect(useCase.execute({ token })).rejects.toMatchObject(invalid);
  });

  it("rejects a token at the exact expiration instant", async () => {
    const { seed, useCase } = await setup();
    const { token, invitation } = await seed("open", false, UserRole.TEACHER);
    jest.useFakeTimers({ now: invitation.expiresAt });
    try {
      await expect(useCase.execute({ token })).rejects.toMatchObject(invalid);
    } finally {
      jest.useRealTimers();
    }
  });
});

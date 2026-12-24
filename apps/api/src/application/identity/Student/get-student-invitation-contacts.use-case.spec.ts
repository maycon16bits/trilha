import { UserRole } from "../../../domain/identity/enums";
import { invitationFixture } from "../../../test/invitation-fixture";
import { GetStudentInvitationContactsUseCase } from "./get-student-invitation-contacts.use-case";

describe("GetStudentInvitationContactsUseCase", () => {
  const invalid = { code: "INVALID_INVITATION", message: "Convite inválido", details: undefined };

  async function setup() {
    const { invitations, crypto, seed } = await invitationFixture();
    return { invitations, seed, useCase: new GetStudentInvitationContactsUseCase(invitations, crypto) };
  }

  it.each([false, true])("returns only contacts on repeated lookups by hash (legacy: %s)", async (legacy) => {
    const { invitations, seed, useCase } = await setup();
    const { invitation, token } = await seed("open", legacy);
    const lookup = jest.spyOn(invitations, "findByTokenHash");
    const contacts = { email: invitation.email.value, phone: invitation.phone.value };

    await expect(useCase.execute({ token })).resolves.toStrictEqual(contacts);
    expect(lookup).toHaveBeenCalledTimes(1);
    expect(lookup).toHaveBeenCalledWith(invitation.tokenHash);
    await expect(useCase.execute({ token })).resolves.toStrictEqual(contacts);
    await expect(invitations.findById(invitation.id)).resolves.toStrictEqual(invitation);
  });

  it("rejects an unknown token even when another invitation is open", async () => {
    const { seed, useCase } = await setup();
    await seed();
    await expect(useCase.execute({ token: "unknown" })).rejects.toMatchObject(invalid);
  });

  it("rejects an open teacher invitation", async () => {
    const { seed, useCase } = await setup();
    const { token } = await seed("open", false, UserRole.TEACHER);
    await expect(useCase.execute({ token })).rejects.toMatchObject(invalid);
  });

  it.each(["used", "revoked", "expired"] as const)("does not disclose the %s state", async (state) => {
    const { seed, useCase } = await setup();
    const { token } = await seed(state);
    await expect(useCase.execute({ token })).rejects.toMatchObject(invalid);
  });

  it("rejects the token at the exact expiration time", async () => {
    const { seed, useCase } = await setup();
    const { invitation, token } = await seed();
    jest.useFakeTimers({ now: invitation.expiresAt });
    try {
      await expect(useCase.execute({ token })).rejects.toMatchObject(invalid);
    } finally {
      jest.useRealTimers();
    }
  });
});

import { Invitation } from "../../../domain/identity/entities";
import { EducationLevel, InvitationStatus, SchoolSituation, UserRole } from "../../../domain/identity/enums";
import { UniqueEntityId } from "../../../domain/shared/unique-entity-id";
import { invitationFixture } from "../../../test/invitation-fixture";
import { InMemoryStudentRegistrationRepository } from "../../../test/repositories/in-memory-student-registration.repository";
import { AcceptStudentInvitationUseCase } from "./accept-student-invitation.use-case";
import { CreateStudentInvitationUseCase } from "./create-student-invitation.use-case";
import { ReissueStudentInvitationUseCase } from "./reissue-student-invitation.use-case";
import { RevokeStudentInvitationUseCase } from "./revoke-student-invitation.use-case";
import { ViewStudentInvitationUseCase } from "./view-student-invitation.use-case";

describe("RevokeStudentInvitationUseCase", () => {
  async function setup(role = UserRole.COORDINATOR, inactive = false) {
    const f = await invitationFixture(role, inactive);
    return { ...f, useCase: new RevokeStudentInvitationUseCase(f.users, f.invitations) };
  }

  it.each([false, true])("revokes an open invitation without replacing it (legacy: %s)", async (legacy) => {
    const f = await setup();
    const { input, invitation } = await f.seed("open", legacy);
    const result = await f.useCase.execute(input);

    expect(result).toEqual({
      invitationId: input.invitationId,
      status: InvitationStatus.REVOKED,
      revokedAt: expect.any(Date),
    });
    const stored = await f.invitations.findById(invitation.id);
    expect(stored?.toJSON()).toEqual({ ...invitation.toJSON(), revokedAt: result.revokedAt });
    expect(stored?.encryptedToken).toBeNull();
    expect(stored?.tokenHash).toBe(invitation.tokenHash);
    expect(await f.invitations.findStudentInvitations()).toHaveLength(1);
    expect(await f.invitations.findOpenByEmail(invitation.email, new Date())).toBeNull();
    expect(
      await new ViewStudentInvitationUseCase(f.users, f.invitations, f.cipher, f.crypto).execute(input),
    ).toMatchObject({ status: InvitationStatus.REVOKED, linkStatus: "CLOSED", token: null });
  });

  it("refuses the old token and permits creating a new invitation with a corrected phone", async () => {
    const f = await setup();
    const { input, invitation, token } = await f.seed();
    const create = new CreateStudentInvitationUseCase(f.users, f.staffProfiles, f.invitations, f.crypto, f.cipher);
    const corrected = { coordinatorId: input.coordinatorId, email: invitation.email.value, phone: "81977776666" };
    await expect(create.execute(corrected)).rejects.toMatchObject({ code: "INVITATION_ALREADY_OPEN" });

    await f.useCase.execute(input);
    const register = new AcceptStudentInvitationUseCase(
      f.invitations,
      f.crypto,
      f.users,
      new InMemoryStudentRegistrationRepository(f.users, f.invitations),
    );
    const form = {
      token,
      name: "Maria Silva",
      password: "senha1234",
      birthDate: new Date("2005-01-01"),
      educationLevel: EducationLevel.HIGH_SCHOOL_3,
      schoolName: "Escola Estadual",
      schoolSituation: SchoolSituation.STUDYING,
      emergencyContact: { name: "Joana Silva", relationship: "mãe", phone: "81988887777", isGuardian: true },
    };
    await expect(register.execute(form)).rejects.toMatchObject({ code: "INVITATION_REVOKED" });
    expect(await f.users.findByEmail(invitation.email)).toBeNull();

    const replacement = await create.execute(corrected);
    expect(replacement.invitationId).not.toBe(input.invitationId);
    expect(replacement.token).not.toBe(token);
    const open = await f.invitations.findOpenByEmail(invitation.email, new Date());
    expect(open?.id.toString()).toBe(replacement.invitationId);
    expect(open?.phone.value).toBe(corrected.phone);
  });

  it.each([
    ["used", "INVITATION_ALREADY_USED"],
    ["revoked", "INVITATION_REVOKED"],
    ["expired", "INVITATION_EXPIRED"],
  ] as const)("rejects a %s invitation without changing it", async (state, code) => {
    const f = await setup();
    const { input, invitation } = await f.seed(state);
    await expect(f.useCase.execute(input)).rejects.toMatchObject({ code });
    const stored = await f.invitations.findById(invitation.id);
    expect(stored?.toJSON()).toEqual(invitation.toJSON());
    expect(stored?.encryptedToken).toBe(invitation.encryptedToken);
  });

  it.each([
    [UserRole.STUDENT, false],
    [UserRole.TEACHER, false],
    [UserRole.COORDINATOR, true],
  ] as const)("rejects unauthorized actors (%s, inactive: %s)", async (role, inactive) => {
    const f = await setup(role, inactive);
    const { input, invitation } = await f.seed();
    await expect(f.useCase.execute(input)).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    expect((await f.invitations.findById(invitation.id))?.encryptedToken).toBe(invitation.encryptedToken);
    expect((await f.invitations.findById(invitation.id))?.revokedAt).toBeNull();
  });

  it("rejects a nonexistent coordinator, a nonexistent invitation and an invalid id", async () => {
    const f = await setup();
    const { input } = await f.seed();
    await expect(f.useCase.execute({ ...input, coordinatorId: new UniqueEntityId().toString() })).rejects.toMatchObject(
      { code: "UNAUTHORIZED" },
    );
    await expect(f.useCase.execute({ ...input, invitationId: new UniqueEntityId().toString() })).rejects.toMatchObject({
      code: "INVITATION_NOT_FOUND",
    });
    await expect(f.useCase.execute({ ...input, invitationId: "invalid-id" })).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });
  });

  it("does not revoke teacher invitations through the student flow", async () => {
    const f = await setup();
    const { input, invitation } = await f.seed();
    const teacher = Invitation.create(
      {
        role: UserRole.TEACHER,
        email: f.coordinator.email,
        phone: invitation.phone,
        tokenHash: f.crypto.hashToken(f.crypto.generateToken()),
        invitedBy: invitation.invitedBy,
        expiresAt: invitation.expiresAt,
      },
      new Date(),
    );
    await f.invitations.add(teacher);
    await expect(f.useCase.execute({ ...input, invitationId: teacher.id.toString() })).rejects.toMatchObject({
      code: "INVITATION_NOT_FOUND",
    });
    expect((await f.invitations.findById(teacher.id))?.revokedAt).toBeNull();
  });

  it("accepts only one concurrent cancellation", async () => {
    const f = await setup();
    const { input, invitation } = await f.seed();
    const results = await Promise.allSettled([f.useCase.execute(input), f.useCase.execute(input)]);
    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect((await f.invitations.findById(invitation.id))?.encryptedToken).toBeNull();
    expect(await f.invitations.findStudentInvitations()).toHaveLength(1);
  });

  it("does not replace a concurrently cancelled invitation", async () => {
    const f = await setup();
    const { input, invitation } = await f.seed("open", true);
    const reissue = new ReissueStudentInvitationUseCase(f.users, f.staffProfiles, f.invitations, f.crypto, f.cipher);
    const results = await Promise.allSettled([f.useCase.execute(input), reissue.execute(input)]);
    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect((await f.invitations.findById(invitation.id))?.revokedAt).not.toBeNull();
    expect(await f.invitations.findStudentInvitations()).toHaveLength(results[0]?.status === "fulfilled" ? 1 : 2);
  });
});

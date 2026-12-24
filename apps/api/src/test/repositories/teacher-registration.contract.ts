import { randomBytes } from "node:crypto";
import { Invitation, StaffProfile, User } from "../../domain/identity/entities";
import { UserRole } from "../../domain/identity/enums";
import type {
  InvitationRepository,
  StaffProfileRepository,
  TeacherRegistrationRepository,
  UserRepository,
} from "../../domain/identity/repositories";

interface RegistrationRepositories {
  users: UserRepository;
  staffProfiles: Pick<StaffProfileRepository, "findById" | "add">;
  invitations: InvitationRepository;
  registrations: TeacherRegistrationRepository;
}

export function teacherRegistrationContract(repositories: () => RegistrationRepositories) {
  async function setup() {
    const repos = repositories();
    const now = new Date();
    const account = { name: "Test User", phone: "81999999999", passwordHash: "unused" };
    const coordinator = User.create({ ...account, email: "coord@example.com", role: UserRole.COORDINATOR }, now);
    const inviter = StaffProfile.create({ userId: coordinator.id }, now);
    await repos.users.add(coordinator);
    await repos.staffProfiles.add(inviter);
    const user = User.create({ ...account, email: "teacher@example.com", role: UserRole.TEACHER }, now);
    const profile = StaffProfile.create({ userId: user.id }, now);
    const invitation = Invitation.create(
      {
        role: UserRole.TEACHER,
        email: user.email,
        phone: user.phone,
        invitedBy: coordinator.id,
        tokenHash: randomBytes(32).toString("hex"),
        encryptedToken: "encrypted",
        expiresAt: new Date(now.getTime() + 60_000),
      },
      now,
    );
    await repos.invitations.add(invitation);
    const original = await repos.invitations.findById(invitation.id);
    if (!original) throw new Error("Missing invitation fixture");
    invitation.accept(user.id, now);
    return { ...repos, user, profile, inviter, invitation, original };
  }

  it("persists the user, linked staff profile and consumed invitation together", async () => {
    const f = await setup();
    await f.registrations.save(f.user, f.profile, f.invitation);
    expect((await f.users.findById(f.user.id))?.toJSON()).toEqual(f.user.toJSON());
    expect((await f.staffProfiles.findById(f.user.id))?.toJSON()).toEqual(f.profile.toJSON());
    const stored = await f.invitations.findById(f.invitation.id);
    expect(stored?.toJSON()).toEqual(f.invitation.toJSON());
    expect(stored?.encryptedToken).toBeNull();
  });

  it("preserves the existing user and open invitation when the first insert fails", async () => {
    const f = await setup();
    await f.users.add(f.user);
    await expect(f.registrations.save(f.user, f.profile, f.invitation)).rejects.toMatchObject({
      code: "USER_ALREADY_EXISTS",
    });
    expect((await f.users.findById(f.user.id))?.toJSON()).toEqual(f.user.toJSON());
    expect(await f.staffProfiles.findById(f.user.id)).toBeNull();
    expect(await f.invitations.findById(f.invitation.id)).toStrictEqual(f.original);
  });

  it("rolls back the new account on a profile conflict and permits a retry", async () => {
    const f = await setup();
    await expect(f.registrations.save(f.user, f.inviter, f.invitation)).rejects.toMatchObject({
      code: "STAFF_PROFILE_ALREADY_EXISTS",
    });
    expect(await f.users.findById(f.user.id)).toBeNull();
    expect(await f.staffProfiles.findById(f.user.id)).toBeNull();
    expect((await f.staffProfiles.findById(f.inviter.id))?.toJSON()).toEqual(f.inviter.toJSON());
    expect(await f.invitations.findById(f.invitation.id)).toStrictEqual(f.original);
    await f.registrations.save(f.user, f.profile, f.invitation);
    expect((await f.invitations.findById(f.invitation.id))?.userId).toEqual(f.user.id);
  });

  it("rolls back both inserts when a revocation wins the final conditional update", async () => {
    const f = await setup();
    f.original.revoke(new Date());
    await f.invitations.save(f.original);
    await expect(f.registrations.save(f.user, f.profile, f.invitation)).rejects.toMatchObject({
      code: "INVITATION_UPDATE_CONFLICT",
    });
    expect(await f.users.findById(f.user.id)).toBeNull();
    expect(await f.staffProfiles.findById(f.user.id)).toBeNull();
    expect(await f.invitations.findById(f.invitation.id)).toStrictEqual(f.original);
  });
}

import type { Invitation, StaffProfile, User } from "../../domain/identity/entities";
import type { TeacherRegistrationRepository } from "../../domain/identity/repositories";
import type { InMemoryInvitationRepository } from "./in-memory-invitation.repository";
import type { InMemoryStaffProfileRepository } from "./in-memory-staff-profile.repository";
import type { InMemoryUserRepository } from "./in-memory-user.repository";

export class InMemoryTeacherRegistrationRepository implements TeacherRegistrationRepository {
  constructor(
    private readonly users: InMemoryUserRepository,
    private readonly staffProfiles: InMemoryStaffProfileRepository,
    private readonly invitations: InMemoryInvitationRepository,
  ) {}

  async save(user: User, profile: StaffProfile, invitation: Invitation): Promise<void> {
    await this.users.add(user);
    let profileAdded = false;
    try {
      await this.staffProfiles.add(profile);
      profileAdded = true;
      await this.invitations.save(invitation);
    } catch (error) {
      if (profileAdded) this.staffProfiles.remove(profile.id);
      this.users.remove(user.id);
      throw error;
    }
  }
}

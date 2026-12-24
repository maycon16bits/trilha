import type { Invitation, StaffProfile, User } from "../entities";

export interface TeacherRegistrationRepository {
  save(user: User, profile: StaffProfile, invitation: Invitation): Promise<void>;
}

import { InMemoryInvitationRepository } from "./in-memory-invitation.repository";
import { InMemoryStaffProfileRepository } from "./in-memory-staff-profile.repository";
import { InMemoryTeacherRegistrationRepository } from "./in-memory-teacher-registration.repository";
import { InMemoryUserRepository } from "./in-memory-user.repository";
import { teacherRegistrationContract } from "./teacher-registration.contract";

describe("InMemoryTeacherRegistrationRepository", () => {
  teacherRegistrationContract(() => {
    const users = new InMemoryUserRepository();
    const staffProfiles = new InMemoryStaffProfileRepository();
    const invitations = new InMemoryInvitationRepository();
    return {
      users,
      staffProfiles,
      invitations,
      registrations: new InMemoryTeacherRegistrationRepository(users, staffProfiles, invitations),
    };
  });
});

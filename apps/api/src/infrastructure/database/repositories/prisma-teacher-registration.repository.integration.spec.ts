import { teacherRegistrationContract } from "../../../test/repositories/teacher-registration.contract";
import { createPrismaClient } from "../prisma";
import { PrismaInvitationRepository } from "./prisma-invitation.repository";
import { PrismaStaffProfileRepository } from "./prisma-staff-profile.repository";
import { PrismaTeacherRegistrationRepository } from "./prisma-teacher-registration.repository";
import { PrismaUserRepository } from "./prisma-user.repository";

describe("PrismaTeacherRegistrationRepository", () => {
  let prisma: ReturnType<typeof createPrismaClient>;

  beforeAll(() => {
    if (!process.env.TEST_DATABASE_URL) throw new Error("TEST_DATABASE_URL não foi configurada");
    prisma = createPrismaClient(process.env.TEST_DATABASE_URL);
  });

  afterAll(async () => {
    await prisma?.$disconnect();
  });

  teacherRegistrationContract(() => ({
    users: new PrismaUserRepository(prisma),
    staffProfiles: new PrismaStaffProfileRepository(prisma),
    invitations: new PrismaInvitationRepository(prisma),
    registrations: new PrismaTeacherRegistrationRepository(prisma),
  }));
});

import type { ContainerInstance } from "typedi";
import {
  ACCESS_TOKEN_SIGNER,
  CORRECTION_ACCESS,
  CRYPTO_SERVICE,
  INVITATION_REPOSITORY,
  INVITATION_TOKEN_CIPHER,
  INVITATION_VALIDITY,
  SEVEN_DAYS_IN_MS,
  STAFF_PROFILE_REPOSITORY,
  STUDENT_APPLICATION_CORRECTION_REPOSITORY,
  STUDENT_APPLICATION_VALIDITY,
  STUDENT_REGISTRATION_REPOSITORY,
  STUDENT_REPOSITORY,
  TEACHER_REGISTRATION_REPOSITORY,
  USER_REPOSITORY,
} from "./application/tokens";
import { PrismaStaffProfileRepository } from "./infrastructure/database/repositories/prisma-staff-profile.repository";
import { PrismaInvitationRepository } from "./infrastructure/database/repositories/prisma-invitation.repository";
import { PrismaStudentRegistrationRepository } from "./infrastructure/database/repositories/prisma-student-registration.repository";
import { PrismaStudentApplicationCorrectionRepository } from "./infrastructure/database/repositories/prisma-student-application-correction.repository";
import { PrismaStudentRepository } from "./infrastructure/database/repositories/prisma-student.repository";
import { PrismaTeacherRegistrationRepository } from "./infrastructure/database/repositories/prisma-teacher-registration.repository";
import { PrismaUserRepository } from "./infrastructure/database/repositories/prisma-user.repository";
import { CryptoService } from "./infrastructure/security/crypto.service";
import type { JwtAccessTokenService } from "./infrastructure/security/jwt-access-token.service";
import { createApp } from "./app";
import type { PrismaClient } from "./generated/prisma/client";
import type { InvitationTokenCipherService } from "./infrastructure/security/invitation-token-cipher.service";

export function createPrismaApp(
  prisma: PrismaClient,
  accessTokens: JwtAccessTokenService,
  invitationCipher: InvitationTokenCipherService,
  crypto = new CryptoService(),
) {
  return createApp({
    prisma,
    accessTokenVerifier: accessTokens,
    services: [
      { id: ACCESS_TOKEN_SIGNER, value: accessTokens },
      { id: STUDENT_APPLICATION_VALIDITY, value: SEVEN_DAYS_IN_MS },
      { id: INVITATION_VALIDITY, value: SEVEN_DAYS_IN_MS },
      { id: USER_REPOSITORY, type: PrismaUserRepository },
      { id: STUDENT_REPOSITORY, type: PrismaStudentRepository },
      { id: STAFF_PROFILE_REPOSITORY, type: PrismaStaffProfileRepository },
      { id: INVITATION_REPOSITORY, type: PrismaInvitationRepository },
      { id: STUDENT_REGISTRATION_REPOSITORY, type: PrismaStudentRegistrationRepository },
      { id: TEACHER_REGISTRATION_REPOSITORY, type: PrismaTeacherRegistrationRepository },
      { id: STUDENT_APPLICATION_CORRECTION_REPOSITORY, type: PrismaStudentApplicationCorrectionRepository },
      { id: CRYPTO_SERVICE, value: crypto },
      { id: INVITATION_TOKEN_CIPHER, value: invitationCipher },
      {
        id: CORRECTION_ACCESS,
        factory: (container: ContainerInstance) => ({
          users: container.get(USER_REPOSITORY),
          students: container.get(STUDENT_REPOSITORY),
          corrections: container.get(STUDENT_APPLICATION_CORRECTION_REPOSITORY),
        }),
      },
    ],
  });
}

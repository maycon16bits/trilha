import "reflect-metadata";
import { AuthenticateUserUseCase } from "./application/identity/Auth/authenticate-user.use-case";
import {
  AcceptStudentInvitationUseCase,
  RejectStudentApplicationUseCase,
  RequestStudentApplicationCorrectionUseCase,
  ViewStudentApplicationUseCase,
  ViewStudentApplicationCorrectionUseCase,
  SubmitStudentApplicationCorrectionUseCase,
} from "./application/identity/Student";
import { CreateStudentInvitationUseCase } from "./application/identity/Student/create-student-invitation.use-case";
import { StaffProfile } from "./domain/identity/entities/staff-profile.entity";
import { PrismaInvitationRepository } from "./infrastructure/database/repositories/prisma-invitation.repository";
import { PrismaStudentRegistrationRepository } from "./infrastructure/database/repositories/prisma-student-registration.repository";
import { PrismaStudentApplicationCorrectionRepository } from "./infrastructure/database/repositories/prisma-student-application-correction.repository";
import { PrismaStudentRepository } from "./infrastructure/database/repositories/prisma-student.repository";
import { PrismaUserRepository } from "./infrastructure/database/repositories/prisma-user.repository";
import { CryptoService } from "./infrastructure/security/crypto.service";
import { JwtAccessTokenService } from "./infrastructure/security/jwt-access-token.service";
import { createApp } from "./app";
import { loadEnv } from "./infrastructure/config/env";
import { createPrismaClient } from "./infrastructure/database/prisma";

const env = loadEnv();
const prisma = createPrismaClient(env.DATABASE_URL);
const users = new PrismaUserRepository(prisma);
const invitations = new PrismaInvitationRepository(prisma);
const crypto = new CryptoService();
const accessTokens = new JwtAccessTokenService(Buffer.from(env.JWT_SECRET, "hex"));
const authenticateUser = new AuthenticateUserUseCase(users, crypto, accessTokens);
const createStudentInvitation = new CreateStudentInvitationUseCase(
  users,
  {
    async findById(id) {
      const row = await prisma.staffProfile.findUnique({ where: { userId: id.toString() } });
      return row ? StaffProfile.restore(row, id) : null;
    },
  },
  invitations,
  crypto,
);
const acceptStudentInvitation = new AcceptStudentInvitationUseCase(
  invitations,
  crypto,
  users,
  new PrismaStudentRegistrationRepository(prisma),
);
const students = new PrismaStudentRepository(prisma);
const corrections = new PrismaStudentApplicationCorrectionRepository(prisma);
const correctionAccess = { users, students, corrections, tokens: crypto };
const app = createApp({
  prisma,
  createStudentInvitation,
  acceptStudentInvitation,
  authenticateUser,
  viewStudentApplication: new ViewStudentApplicationUseCase(users, students),
  rejectStudentApplication: new RejectStudentApplicationUseCase(users, students),
  requestStudentApplicationCorrection: new RequestStudentApplicationCorrectionUseCase(
    users,
    students,
    corrections,
    crypto,
  ),
  viewStudentApplicationCorrection: new ViewStudentApplicationCorrectionUseCase(correctionAccess),
  submitStudentApplicationCorrection: new SubmitStudentApplicationCorrectionUseCase(correctionAccess),
  accessTokenVerifier: accessTokens,
});

app.listen(env.PORT, () => {
  console.log(`Server running at http://localhost:${env.PORT}`);
});

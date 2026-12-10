import express from "express";
import { useContainer, useExpressServer, type RoutingControllersOptions } from "routing-controllers";
import { Container } from "typedi";
import { PRISMA, type QueryClient } from "./infrastructure/database/tokens";
import type { AuthenticateUserUseCase } from "./application/identity/Auth/authenticate-user.use-case";
import { AUTHENTICATE_USER, AuthController } from "./http/controllers/auth.controller";
import {
  REJECT_STUDENT_APPLICATION,
  REQUEST_STUDENT_APPLICATION_CORRECTION,
  STUDENT_APPLICATIONS,
  SUBMIT_STUDENT_APPLICATION_CORRECTION,
  VIEW_STUDENT_APPLICATION_CORRECTION,
  StudentApplicationsController,
} from "./http/controllers/student-applications.controller";
import { HealthController } from "./http/controllers/health.controller";
import {
  ACCEPT_STUDENT_INVITATION,
  CREATE_STUDENT_INVITATION,
  InvitationsController,
} from "./http/controllers/invitations.controller";
import type { CreateStudentInvitationUseCase } from "./application/identity/Student/create-student-invitation.use-case";
import type {
  AcceptStudentInvitationUseCase,
  RejectStudentApplicationUseCase,
  RequestStudentApplicationCorrectionUseCase,
  ViewStudentApplicationUseCase,
  ViewStudentApplicationCorrectionUseCase,
  SubmitStudentApplicationCorrectionUseCase,
} from "./application/identity/Student";
import { ErrorHandlerMiddleware } from "./http/middleware/error-handler.middleware";

import {
  ACCESS_TOKEN_VERIFIER,
  type AccessTokenVerifier,
  type AuthenticatedRequest,
} from "./http/middleware/authentication.middleware";

type AppDependencies = {
  prisma: QueryClient;
  accessTokenVerifier?: AccessTokenVerifier;
  authenticateUser?: Pick<AuthenticateUserUseCase, "execute">;
  acceptStudentInvitation?: Pick<AcceptStudentInvitationUseCase, "execute">;
  createStudentInvitation?: Pick<CreateStudentInvitationUseCase, "execute">;
  viewStudentApplication?: Pick<ViewStudentApplicationUseCase, "execute">;
  rejectStudentApplication?: Pick<RejectStudentApplicationUseCase, "execute">;
  requestStudentApplicationCorrection?: Pick<RequestStudentApplicationCorrectionUseCase, "execute">;
  viewStudentApplicationCorrection?: Pick<ViewStudentApplicationCorrectionUseCase, "execute">;
  submitStudentApplicationCorrection?: Pick<SubmitStudentApplicationCorrectionUseCase, "execute">;
  currentUserChecker?: RoutingControllersOptions["currentUserChecker"];
  controllers?: RoutingControllersOptions["controllers"];
};

export function createApp({
  prisma,
  accessTokenVerifier,
  authenticateUser,
  createStudentInvitation,
  acceptStudentInvitation,
  viewStudentApplication,
  rejectStudentApplication,
  requestStudentApplicationCorrection,
  viewStudentApplicationCorrection,
  submitStudentApplicationCorrection,
  currentUserChecker = ({ request }: { request: AuthenticatedRequest }) => request.authenticatedUser,
  controllers = [
    HealthController,
    ...(createStudentInvitation || acceptStudentInvitation ? [InvitationsController] : []),
    ...(viewStudentApplication ||
    rejectStudentApplication ||
    requestStudentApplicationCorrection ||
    viewStudentApplicationCorrection ||
    submitStudentApplicationCorrection
      ? [StudentApplicationsController]
      : []),
    ...(authenticateUser ? [AuthController] : []),
  ],
}: AppDependencies) {
  Container.set(CREATE_STUDENT_INVITATION, createStudentInvitation ?? null);
  Container.set(ACCEPT_STUDENT_INVITATION, acceptStudentInvitation ?? null);
  Container.set(STUDENT_APPLICATIONS, viewStudentApplication ?? null);
  Container.set(REJECT_STUDENT_APPLICATION, rejectStudentApplication ?? null);
  Container.set(REQUEST_STUDENT_APPLICATION_CORRECTION, requestStudentApplicationCorrection ?? null);
  Container.set(VIEW_STUDENT_APPLICATION_CORRECTION, viewStudentApplicationCorrection ?? null);
  Container.set(SUBMIT_STUDENT_APPLICATION_CORRECTION, submitStudentApplicationCorrection ?? null);
  if (authenticateUser) {
    Container.set(AUTHENTICATE_USER, authenticateUser);
  }
  Container.set(PRISMA, prisma);
  useContainer(Container);

  const app = express();
  app.locals[ACCESS_TOKEN_VERIFIER] = accessTokenVerifier;
  useExpressServer(app, {
    controllers,
    currentUserChecker,
    middlewares: [ErrorHandlerMiddleware],
    defaultErrorHandler: false,
    validation: { whitelist: true, forbidNonWhitelisted: true },
  });

  return app;
}

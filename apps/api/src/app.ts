import express from "express";
import { randomUUID } from "node:crypto";
import { registerRateLimits } from "./http/middleware/rate-limit.middleware";
import { useContainer, useExpressServer, type RoutingControllersOptions } from "routing-controllers";
import { Container, ContainerInstance, type ServiceOptions } from "typedi";
import { PRISMA, type QueryClient } from "./infrastructure/database/tokens";
import { AuthController } from "./http/controllers/auth/auth.controller";
import { ClassGroupsController } from "./http/controllers/class-groups/class-groups.controller";
import { ClassSubjectsController } from "./http/controllers/class-subjects/class-subjects.controller";
import { StudentApplicationsController } from "./http/controllers/student-applications/student-applications.controller";
import { SubjectsController } from "./http/controllers/subjects/subjects.controller";
import { HealthController } from "./http/controllers/health/health.controller";
import { InvitationsController } from "./http/controllers/invitations/invitations.controller";
import { TeacherInvitationsController } from "./http/controllers/teacher-invitations/teacher-invitations.controller";
import { TeachersController } from "./http/controllers/teachers/teachers.controller";
import { ErrorHandlerMiddleware } from "./http/middleware/error-handler.middleware";
import { swaggerRouter } from "./http/swagger";

import {
  ACCESS_TOKEN_VERIFIER,
  type AccessTokenVerifier,
  type AuthenticatedRequest,
} from "./http/middleware/authentication.middleware";

const appContainers = new WeakMap<express.Application, ContainerInstance>();

type AppDependencies = {
  prisma: QueryClient;
  accessTokenVerifier?: AccessTokenVerifier;
  services?: ServiceOptions[];
  currentUserChecker?: RoutingControllersOptions["currentUserChecker"];
  controllers?: RoutingControllersOptions["controllers"];
};

export function createApp({
  prisma,
  accessTokenVerifier,
  services = [],
  currentUserChecker = ({ request }: { request: AuthenticatedRequest }) => request.authenticatedUser,
  controllers = [
    HealthController,
    InvitationsController,
    TeacherInvitationsController,
    TeachersController,
    StudentApplicationsController,
    SubjectsController,
    ClassGroupsController,
    ClassSubjectsController,
    AuthController,
  ],
}: AppDependencies) {
  const container = new ContainerInstance("http");
  container.set(services);
  container.set(PRISMA, prisma);

  useContainer({
    get(type, action) {
      const appContainer = action && appContainers.get(action.request.app);
      return appContainer ? appContainer.get(type) : Container.get(type);
    },
  });

  const app = express();
  appContainers.set(app, container);
  app.locals[ACCESS_TOKEN_VERIFIER] = accessTokenVerifier;
  app.use((_req, res, next) => {
    res.set("X-Request-Id", randomUUID());
    next();
  });
  registerRateLimits(app);
  app.use(swaggerRouter);
  useExpressServer(app, {
    controllers,
    currentUserChecker,
    middlewares: [ErrorHandlerMiddleware],
    defaultErrorHandler: false,
    validation: { whitelist: true, forbidNonWhitelisted: true },
  });

  return app;
}

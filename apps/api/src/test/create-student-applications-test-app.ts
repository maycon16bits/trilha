import type { ServiceOptions } from "typedi";
import { createApp } from "../app";
import {
  ApproveStudentApplicationUseCase,
  ListStudentApplicationsUseCase,
  RejectStudentApplicationUseCase,
  RequestStudentApplicationCorrectionUseCase,
  SubmitStudentApplicationCorrectionUseCase,
  ViewMyStudentApplicationUseCase,
  ViewStudentApplicationCorrectionUseCase,
  ViewStudentApplicationUseCase,
} from "../application/identity/student";
import { StudentApplicationsController } from "../http/controllers/student-applications/student-applications.controller";
import type { AccessTokenVerifier } from "../http/middleware/authentication.middleware";

const useCases = [
  ApproveStudentApplicationUseCase,
  ListStudentApplicationsUseCase,
  RejectStudentApplicationUseCase,
  RequestStudentApplicationCorrectionUseCase,
  SubmitStudentApplicationCorrectionUseCase,
  ViewMyStudentApplicationUseCase,
  ViewStudentApplicationCorrectionUseCase,
  ViewStudentApplicationUseCase,
];

export function createStudentApplicationsTestApp({
  accessTokenVerifier,
  prisma = { $queryRaw: jest.fn() },
  services,
}: {
  accessTokenVerifier?: AccessTokenVerifier;
  prisma?: Parameters<typeof createApp>[0]["prisma"];
  services: ServiceOptions[];
}) {
  const unusedUseCases = useCases.filter((id) => !services.some((service) => service.id === id));

  return createApp({
    prisma,
    accessTokenVerifier,
    controllers: [StudentApplicationsController],
    services: [...unusedUseCases.map((id) => ({ id, value: null })), ...services],
  });
}

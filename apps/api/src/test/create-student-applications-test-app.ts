import type { ServiceOptions } from "typedi";
import { createApp } from "../app";
import {
  ApproveStudentApplicationUseCase,
  RejectStudentApplicationUseCase,
  RequestStudentApplicationCorrectionUseCase,
  SubmitStudentApplicationCorrectionUseCase,
  ViewStudentApplicationCorrectionUseCase,
  ViewStudentApplicationUseCase,
} from "../application/identity/Student";
import { StudentApplicationsController } from "../http/controllers/student-applications.controller";
import type { AccessTokenVerifier } from "../http/middleware/authentication.middleware";

const useCases = [
  ApproveStudentApplicationUseCase,
  RejectStudentApplicationUseCase,
  RequestStudentApplicationCorrectionUseCase,
  SubmitStudentApplicationCorrectionUseCase,
  ViewStudentApplicationCorrectionUseCase,
  ViewStudentApplicationUseCase,
];

export function createStudentApplicationsTestApp({
  accessTokenVerifier,
  services,
}: {
  accessTokenVerifier?: AccessTokenVerifier;
  services: ServiceOptions[];
}) {
  const unusedUseCases = useCases.filter((id) => !services.some((service) => service.id === id));

  return createApp({
    prisma: { $queryRaw: jest.fn() },
    accessTokenVerifier,
    controllers: [StudentApplicationsController],
    services: [...unusedUseCases.map((id) => ({ id, value: null })), ...services],
  });
}

import {
  Body,
  CurrentUser,
  Get,
  Header,
  HeaderParam,
  HttpCode,
  JsonController,
  NotFoundError,
  Param,
  Post,
} from "routing-controllers";
import { Inject, Service, Token } from "typedi";
import type {
  RejectStudentApplicationUseCase,
  RequestStudentApplicationCorrectionUseCase,
  ViewStudentApplicationUseCase,
  ViewStudentApplicationCorrectionUseCase,
  SubmitStudentApplicationCorrectionUseCase,
} from "../../application/identity/Student";
import { UserRole } from "../../domain/identity/enums";
import type { RejectStudentApplicationDto } from "../dtos/reject-student-application.dto";
import { Authenticated, type AuthenticatedUser } from "../middleware/authentication.middleware";

type ViewStudentApplication = Pick<ViewStudentApplicationUseCase, "execute">;

type RejectStudentApplication = Pick<RejectStudentApplicationUseCase, "execute">;

type RequestCorrection = Pick<RequestStudentApplicationCorrectionUseCase, "execute">;

export const REQUEST_STUDENT_APPLICATION_CORRECTION = new Token<RequestCorrection>(
  "REQUEST_STUDENT_APPLICATION_CORRECTION",
);

type ViewCorrection = Pick<ViewStudentApplicationCorrectionUseCase, "execute">;
type SubmitCorrection = Pick<SubmitStudentApplicationCorrectionUseCase, "execute">;

export const VIEW_STUDENT_APPLICATION_CORRECTION = new Token<ViewCorrection>("VIEW_STUDENT_APPLICATION_CORRECTION");
export const SUBMIT_STUDENT_APPLICATION_CORRECTION = new Token<SubmitCorrection>(
  "SUBMIT_STUDENT_APPLICATION_CORRECTION",
);

function correctionToken(authorization?: string): string {
  return /^Bearer ([^\s]+)$/i.exec(authorization ?? "")?.[1] ?? "";
}

export const STUDENT_APPLICATIONS = new Token<ViewStudentApplication>("STUDENT_APPLICATIONS");
export const REJECT_STUDENT_APPLICATION = new Token<RejectStudentApplication>("REJECT_STUDENT_APPLICATION");

@Service({ transient: true })
@JsonController("/student-applications")
export class StudentApplicationsController {
  constructor(
    @Inject(STUDENT_APPLICATIONS) private readonly viewApplication: ViewStudentApplication,
    @Inject(REJECT_STUDENT_APPLICATION) private readonly rejectApplication: RejectStudentApplication,
    @Inject(REQUEST_STUDENT_APPLICATION_CORRECTION) private readonly requestCorrection: RequestCorrection,
    @Inject(VIEW_STUDENT_APPLICATION_CORRECTION) private readonly viewCorrection: ViewCorrection | null,
    @Inject(SUBMIT_STUDENT_APPLICATION_CORRECTION) private readonly submitCorrection: SubmitCorrection | null,
  ) {}

  @Get("/:studentId")
  @Authenticated(UserRole.COORDINATOR)
  @Header("Cache-Control", "no-store")
  view(@CurrentUser({ required: true }) user: AuthenticatedUser, @Param("studentId") studentId: string) {
    return this.viewApplication.execute({ coordinatorId: user.id, studentId });
  }

  @Post("/:studentId/reject")
  @Authenticated(UserRole.COORDINATOR)
  @Header("Cache-Control", "no-store")
  reject(
    @CurrentUser({ required: true }) user: AuthenticatedUser,
    @Param("studentId") studentId: string,
    @Body() body?: RejectStudentApplicationDto,
  ) {
    return this.rejectApplication.execute({ coordinatorId: user.id, studentId, reason: body?.reason });
  }

  @Post("/:studentId/request-correction")
  @Authenticated(UserRole.COORDINATOR)
  @Header("Cache-Control", "no-store")
  @HttpCode(201)
  requestApplicationCorrection(
    @CurrentUser({ required: true }) user: AuthenticatedUser,
    @Param("studentId") studentId: string,
    @Body() body?: { fields?: unknown },
  ) {
    return this.requestCorrection.execute({ coordinatorId: user.id, studentId, fields: body?.fields });
  }

  @Get("/correction/form")
  @Header("Cache-Control", "no-store")
  viewApplicationCorrection(@HeaderParam("authorization") authorization?: string) {
    if (!this.viewCorrection) throw new NotFoundError();
    return this.viewCorrection.execute({ token: correctionToken(authorization) });
  }

  @Post("/correction/submit")
  @Header("Cache-Control", "no-store")
  submitApplicationCorrection(
    @HeaderParam("authorization") authorization?: string,
    @Body() body?: { changes?: unknown },
  ) {
    if (!this.submitCorrection) throw new NotFoundError();
    return this.submitCorrection.execute({ token: correctionToken(authorization), changes: body?.changes });
  }
}

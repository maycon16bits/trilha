import {
  Body,
  CurrentUser,
  Get,
  Header,
  HeaderParam,
  HttpCode,
  JsonController,
  Param,
  Post,
} from "routing-controllers";
import { Service } from "typedi";
import {
  ApproveStudentApplicationUseCase,
  RejectStudentApplicationUseCase,
  RequestStudentApplicationCorrectionUseCase,
  ViewStudentApplicationUseCase,
  ViewStudentApplicationCorrectionUseCase,
  SubmitStudentApplicationCorrectionUseCase,
} from "../../application/identity/Student";
import { UserRole } from "../../domain/identity/enums";
import type { RejectStudentApplicationDto } from "../dtos/reject-student-application.dto";
import { Authenticated, type AuthenticatedUser } from "../middleware/authentication.middleware";

function correctionToken(authorization?: string): string {
  return /^Bearer ([^\s]+)$/i.exec(authorization ?? "")?.[1] ?? "";
}

@Service({ transient: true })
@JsonController("/student-applications")
export class StudentApplicationsController {
  constructor(
    private readonly viewApplication: ViewStudentApplicationUseCase,
    private readonly approveApplication: ApproveStudentApplicationUseCase,
    private readonly rejectApplication: RejectStudentApplicationUseCase,
    private readonly requestCorrection: RequestStudentApplicationCorrectionUseCase,
    private readonly viewCorrection: ViewStudentApplicationCorrectionUseCase,
    private readonly submitCorrection: SubmitStudentApplicationCorrectionUseCase,
  ) {}

  @Get("/:studentId")
  @Authenticated(UserRole.COORDINATOR)
  @Header("Cache-Control", "no-store")
  view(@CurrentUser({ required: true }) user: AuthenticatedUser, @Param("studentId") studentId: string) {
    return this.viewApplication.execute({ coordinatorId: user.id, studentId });
  }

  @Post("/:studentId/approve")
  @Authenticated(UserRole.COORDINATOR)
  @Header("Cache-Control", "no-store")
  approve(@CurrentUser({ required: true }) user: AuthenticatedUser, @Param("studentId") studentId: string) {
    return this.approveApplication.execute({ coordinatorId: user.id, studentId });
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
    return this.viewCorrection.execute({ token: correctionToken(authorization) });
  }

  @Post("/correction/submit")
  @Header("Cache-Control", "no-store")
  submitApplicationCorrection(
    @HeaderParam("authorization") authorization?: string,
    @Body() body?: { changes?: unknown },
  ) {
    return this.submitCorrection.execute({ token: correctionToken(authorization), changes: body?.changes });
  }
}

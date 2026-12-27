import { IsString, MaxLength } from "class-validator";
import type { Request } from "express";
import { Body, CurrentUser, Get, Header, HttpCode, JsonController, Param, Post, Req } from "routing-controllers";
import { Service } from "typedi";
import {
  ApproveStudentApplicationUseCase,
  ListStudentApplicationsUseCase,
  type StudentApplicationListStatus,
  RejectStudentApplicationUseCase,
  RequestStudentApplicationCorrectionUseCase,
  ViewMyStudentApplicationUseCase,
  ViewStudentApplicationUseCase,
  ViewStudentApplicationCorrectionUseCase,
  SubmitStudentApplicationCorrectionUseCase,
} from "../../../application/identity/student";
import { BadRequestError } from "../../../domain/errors/bad-request.error";
import { UserRole } from "../../../domain/identity/enums";
import type { RejectStudentApplicationDto } from "../../dtos/reject-student-application.dto";
import { Authenticated, type AuthenticatedUser } from "../../middleware/authentication.middleware";
import { readQueryInteger, readQueryString } from "../../query";

class ApplicationSearchDto {
  @IsString()
  @MaxLength(254)
  search!: string;
}

@Service({ transient: true })
@JsonController("/student-applications")
export class StudentApplicationsController {
  constructor(
    private readonly listApplications: ListStudentApplicationsUseCase,
    private readonly viewApplication: ViewStudentApplicationUseCase,
    private readonly viewMyApplication: ViewMyStudentApplicationUseCase,
    private readonly approveApplication: ApproveStudentApplicationUseCase,
    private readonly rejectApplication: RejectStudentApplicationUseCase,
    private readonly requestCorrection: RequestStudentApplicationCorrectionUseCase,
    private readonly viewCorrection: ViewStudentApplicationCorrectionUseCase,
    private readonly submitCorrection: SubmitStudentApplicationCorrectionUseCase,
  ) {}

  @Get()
  @Authenticated(UserRole.COORDINATOR)
  @Header("Cache-Control", "no-store")
  list(@CurrentUser({ required: true }) user: AuthenticatedUser, @Req() request: Request) {
    return this.getPage(user, request.query);
  }

  @Post("/search")
  @HttpCode(200)
  @Authenticated(UserRole.COORDINATOR)
  @Header("Cache-Control", "no-store")
  search(
    @CurrentUser({ required: true }) user: AuthenticatedUser,
    @Req() request: Request,
    @Body({ required: true }) body: ApplicationSearchDto,
  ) {
    return this.getPage(user, request.query, body.search);
  }

  private getPage(user: AuthenticatedUser, query: Request["query"], search?: string) {
    if (query.search !== undefined)
      throw new BadRequestError("Envie a busca pelo corpo de POST /student-applications/search");
    return this.listApplications.execute({
      coordinatorId: user.id,
      status: readQueryString(query, "status") as StudentApplicationListStatus | undefined,
      search,
      page: readQueryInteger(query, "page"),
      limit: readQueryInteger(query, "limit"),
    });
  }

  @Get("/me")
  @Authenticated(UserRole.STUDENT)
  @Header("Cache-Control", "no-store")
  viewMe(@CurrentUser({ required: true }) user: AuthenticatedUser) {
    return this.viewMyApplication.execute({ userId: user.id });
  }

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
    @Body() body?: { fields?: unknown; reason?: unknown },
  ) {
    return this.requestCorrection.execute({
      coordinatorId: user.id,
      studentId,
      fields: body?.fields,
      reason: body?.reason,
    });
  }

  @Get("/correction/form")
  @Authenticated(UserRole.STUDENT)
  @Header("Cache-Control", "no-store")
  viewApplicationCorrection(@CurrentUser({ required: true }) user: AuthenticatedUser) {
    return this.viewCorrection.execute({ userId: user.id });
  }

  @Post("/correction/submit")
  @Authenticated(UserRole.STUDENT)
  @Header("Cache-Control", "no-store")
  submitApplicationCorrection(
    @CurrentUser({ required: true }) user: AuthenticatedUser,
    @Body() body?: { correctionRequestId?: unknown; changes?: unknown },
  ) {
    return this.submitCorrection.execute({
      userId: user.id,
      correctionRequestId: body?.correctionRequestId,
      changes: body?.changes,
    });
  }
}

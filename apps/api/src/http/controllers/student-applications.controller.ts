import { Body, CurrentUser, Get, Header, JsonController, NotFoundError, Param, Post } from "routing-controllers";
import { Inject, Service, Token } from "typedi";
import type {
  RejectStudentApplicationUseCase,
  ViewStudentApplicationUseCase,
} from "../../application/identity/Student";
import { UserRole } from "../../domain/identity/enums";
import type { RejectStudentApplicationDto } from "../dtos/reject-student-application.dto";
import { Authenticated, type AuthenticatedUser } from "../middleware/authentication.middleware";

type ViewStudentApplication = Pick<ViewStudentApplicationUseCase, "execute">;

type RejectStudentApplication = Pick<RejectStudentApplicationUseCase, "execute">;

export const STUDENT_APPLICATIONS = new Token<ViewStudentApplication>("STUDENT_APPLICATIONS");
export const REJECT_STUDENT_APPLICATION = new Token<RejectStudentApplication>("REJECT_STUDENT_APPLICATION");

@Service({ transient: true })
@JsonController("/student-applications")
export class StudentApplicationsController {
  constructor(
    @Inject(STUDENT_APPLICATIONS) private readonly viewApplication: ViewStudentApplication,
    @Inject(REJECT_STUDENT_APPLICATION) private readonly rejectApplication: RejectStudentApplication,
  ) {}

  @Get("/:studentId")
  @Authenticated(UserRole.COORDINATOR)
  @Header("Cache-Control", "no-store")
  view(@CurrentUser({ required: true }) user: AuthenticatedUser, @Param("studentId") studentId: string) {
    if (!this.viewApplication) throw new NotFoundError();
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
}

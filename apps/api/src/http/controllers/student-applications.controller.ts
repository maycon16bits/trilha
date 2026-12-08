import { CurrentUser, Get, Header, JsonController, Param } from "routing-controllers";
import { Inject, Service, Token } from "typedi";
import type { ViewStudentApplicationUseCase } from "../../application/identity/Student";
import { UserRole } from "../../domain/identity/enums";
import { Authenticated, type AuthenticatedUser } from "../middleware/authentication.middleware";

type ViewStudentApplication = Pick<ViewStudentApplicationUseCase, "execute">;

export const STUDENT_APPLICATIONS = new Token<ViewStudentApplication>("STUDENT_APPLICATIONS");

@Service()
@JsonController("/student-applications")
export class StudentApplicationsController {
  constructor(@Inject(STUDENT_APPLICATIONS) private readonly viewApplication: ViewStudentApplication) {}

  @Get("/:studentId")
  @Authenticated(UserRole.COORDINATOR)
  @Header("Cache-Control", "no-store")
  view(@CurrentUser({ required: true }) user: AuthenticatedUser, @Param("studentId") studentId: string) {
    return this.viewApplication.execute({ coordinatorId: user.id, studentId });
  }
}

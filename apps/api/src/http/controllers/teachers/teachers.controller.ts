import { CurrentUser, Get, Header, JsonController } from "routing-controllers";
import { Service } from "typedi";
import { ListActiveTeachersUseCase, ViewMyTeacherProfileUseCase } from "../../../application/identity/teacher";
import { UserRole } from "../../../domain/identity/enums";
import { Authenticated, type AuthenticatedUser } from "../../middleware/authentication.middleware";

@Service({ transient: true })
@JsonController("/teachers")
export class TeachersController {
  constructor(
    private readonly viewMyTeacherProfile: ViewMyTeacherProfileUseCase,
    private readonly listActiveTeachers: ListActiveTeachersUseCase,
  ) {}

  @Get("/active")
  @Authenticated(UserRole.COORDINATOR)
  @Header("Cache-Control", "no-store")
  active(@CurrentUser({ required: true }) user: AuthenticatedUser) {
    return this.listActiveTeachers.execute({ coordinatorId: user.id });
  }

  @Get("/me")
  @Authenticated(UserRole.TEACHER)
  @Header("Cache-Control", "no-store")
  me(@CurrentUser({ required: true }) user: AuthenticatedUser) {
    return this.viewMyTeacherProfile.execute({ userId: user.id });
  }
}

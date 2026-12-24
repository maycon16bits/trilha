import { CurrentUser, Get, Header, JsonController } from "routing-controllers";
import { Service } from "typedi";
import { ViewMyTeacherProfileUseCase } from "../../application/identity/Teacher";
import { UserRole } from "../../domain/identity/enums";
import { Authenticated, type AuthenticatedUser } from "../middleware/authentication.middleware";

@Service({ transient: true })
@JsonController("/teachers")
export class TeachersController {
  constructor(private readonly viewMyTeacherProfile: ViewMyTeacherProfileUseCase) {}

  @Get("/me")
  @Authenticated(UserRole.TEACHER)
  @Header("Cache-Control", "no-store")
  me(@CurrentUser({ required: true }) user: AuthenticatedUser) {
    return this.viewMyTeacherProfile.execute({ userId: user.id });
  }
}

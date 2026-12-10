import { Body, CurrentUser, Header, HttpCode, JsonController, Post } from "routing-controllers";
import { Service } from "typedi";
import { AcceptStudentInvitationUseCase } from "../../application/identity/Student";
import { CreateStudentInvitationUseCase } from "../../application/identity/Student/create-student-invitation.use-case";
import { UserRole } from "../../domain/identity/enums";
import { Authenticated, type AuthenticatedUser } from "../middleware/authentication.middleware";
import { AcceptStudentInvitationDto } from "../dtos/accept-student-invitation.dto";
import { CreateStudentInvitationDto } from "../dtos/create-student-invitation.dto";

@Service()
@JsonController("/invitations")
export class InvitationsController {
  constructor(
    private readonly createInvitation: CreateStudentInvitationUseCase,
    private readonly acceptInvitation: AcceptStudentInvitationUseCase,
  ) {}

  @Post()
  @Authenticated(UserRole.COORDINATOR)
  @HttpCode(201)
  @Header("Cache-Control", "no-store")
  create(
    @CurrentUser({ required: true }) user: AuthenticatedUser,
    @Body({ required: true }) body: CreateStudentInvitationDto,
  ) {
    return this.createInvitation.execute({ coordinatorId: user.id, email: body.email, phone: body.phone });
  }

  @Post("/accept")
  @HttpCode(201)
  @Header("Cache-Control", "no-store")
  accept(@Body({ required: true }) body: AcceptStudentInvitationDto) {
    return this.acceptInvitation.execute({ ...body, birthDate: new Date(body.birthDate) });
  }
}

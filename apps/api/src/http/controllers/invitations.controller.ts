import { Body, CurrentUser, Header, HttpCode, JsonController, Post } from "routing-controllers";
import { Inject, Service, Token } from "typedi";
import type { CreateStudentInvitationUseCase } from "../../application/identity/Student/create-student-invitation.use-case";
import { UserRole } from "../../domain/identity/enums";
import { Authenticated, type AuthenticatedUser } from "../middleware/authentication.middleware";
import { CreateStudentInvitationDto } from "../dtos/create-student-invitation.dto";

type CreateStudentInvitation = Pick<CreateStudentInvitationUseCase, "execute">;

export const CREATE_STUDENT_INVITATION = new Token<CreateStudentInvitation>("CREATE_STUDENT_INVITATION");

@Service()
@JsonController("/invitations")
export class InvitationsController {
  constructor(@Inject(CREATE_STUDENT_INVITATION) private readonly createInvitation: CreateStudentInvitation) {}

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
}

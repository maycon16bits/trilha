import { Body, CurrentUser, Header, HttpCode, JsonController, NotFoundError, Post } from "routing-controllers";
import { Inject, Service, Token } from "typedi";
import type { AcceptStudentInvitationUseCase } from "../../application/identity/Student";
import type { CreateStudentInvitationUseCase } from "../../application/identity/Student/create-student-invitation.use-case";
import { UserRole } from "../../domain/identity/enums";
import { Authenticated, type AuthenticatedUser } from "../middleware/authentication.middleware";
import { AcceptStudentInvitationDto } from "../dtos/accept-student-invitation.dto";
import { CreateStudentInvitationDto } from "../dtos/create-student-invitation.dto";

type CreateStudentInvitation = Pick<CreateStudentInvitationUseCase, "execute">;

type AcceptStudentInvitation = Pick<AcceptStudentInvitationUseCase, "execute">;

export const CREATE_STUDENT_INVITATION = new Token<CreateStudentInvitation | null>("CREATE_STUDENT_INVITATION");
export const ACCEPT_STUDENT_INVITATION = new Token<AcceptStudentInvitation | null>("ACCEPT_STUDENT_INVITATION");

@Service()
@JsonController("/invitations")
export class InvitationsController {
  constructor(
    @Inject(CREATE_STUDENT_INVITATION) private readonly createInvitation: CreateStudentInvitation | null,
    @Inject(ACCEPT_STUDENT_INVITATION) private readonly acceptInvitation: AcceptStudentInvitation | null,
  ) {}

  @Post()
  @Authenticated(UserRole.COORDINATOR)
  @HttpCode(201)
  @Header("Cache-Control", "no-store")
  create(
    @CurrentUser({ required: true }) user: AuthenticatedUser,
    @Body({ required: true }) body: CreateStudentInvitationDto,
  ) {
    if (!this.createInvitation) throw new NotFoundError();
    return this.createInvitation.execute({ coordinatorId: user.id, email: body.email, phone: body.phone });
  }

  @Post("/accept")
  @HttpCode(201)
  @Header("Cache-Control", "no-store")
  accept(@Body({ required: true }) body: AcceptStudentInvitationDto) {
    if (!this.acceptInvitation) throw new NotFoundError();
    return this.acceptInvitation.execute({ ...body, birthDate: new Date(body.birthDate) });
  }
}

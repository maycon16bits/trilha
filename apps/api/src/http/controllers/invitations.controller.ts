import { Body, CurrentUser, Get, Header, HttpCode, JsonController, Param, Post } from "routing-controllers";
import { Service } from "typedi";
import {
  AcceptStudentInvitationUseCase,
  GetStudentInvitationContactsUseCase,
  ViewStudentInvitationUseCase,
  ReissueStudentInvitationUseCase,
  RevokeStudentInvitationUseCase,
} from "../../application/identity/Student";
import { CreateStudentInvitationUseCase } from "../../application/identity/Student/create-student-invitation.use-case";
import { UserRole } from "../../domain/identity/enums";
import { Authenticated, type AuthenticatedUser } from "../middleware/authentication.middleware";
import { AcceptStudentInvitationDto } from "../dtos/accept-student-invitation.dto";
import { CreateStudentInvitationDto } from "../dtos/create-student-invitation.dto";
import { GetStudentInvitationContactsDto } from "../dtos/get-student-invitation-contacts.dto";

@Service({ transient: true })
@JsonController("/invitations")
export class InvitationsController {
  constructor(
    private readonly createInvitation: CreateStudentInvitationUseCase,
    private readonly acceptInvitation: AcceptStudentInvitationUseCase,
    private readonly getInvitationContacts: GetStudentInvitationContactsUseCase,
    private readonly viewInvitation: ViewStudentInvitationUseCase,
    private readonly reissueInvitation: ReissueStudentInvitationUseCase,
    private readonly revokeInvitation: RevokeStudentInvitationUseCase,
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

  @Get("/:invitationId")
  @Authenticated(UserRole.COORDINATOR)
  @Header("Cache-Control", "no-store")
  view(@CurrentUser({ required: true }) user: AuthenticatedUser, @Param("invitationId") invitationId: string) {
    return this.viewInvitation.execute({ coordinatorId: user.id, invitationId });
  }

  @Post("/:invitationId/reissue")
  @Authenticated(UserRole.COORDINATOR)
  @HttpCode(201)
  @Header("Cache-Control", "no-store")
  reissue(@CurrentUser({ required: true }) user: AuthenticatedUser, @Param("invitationId") invitationId: string) {
    return this.reissueInvitation.execute({ coordinatorId: user.id, invitationId });
  }

  @Post("/:invitationId/revoke")
  @Authenticated(UserRole.COORDINATOR)
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  revoke(@CurrentUser({ required: true }) user: AuthenticatedUser, @Param("invitationId") invitationId: string) {
    return this.revokeInvitation.execute({ coordinatorId: user.id, invitationId });
  }

  @Post("/contacts")
  @Header("Cache-Control", "no-store")
  contacts(@Body({ required: true }) body: GetStudentInvitationContactsDto) {
    return this.getInvitationContacts.execute({ token: body.token });
  }

  @Post("/accept")
  @HttpCode(201)
  @Header("Cache-Control", "no-store")
  accept(@Body({ required: true }) body: AcceptStudentInvitationDto) {
    return this.acceptInvitation.execute({ ...body, birthDate: new Date(body.birthDate) });
  }
}

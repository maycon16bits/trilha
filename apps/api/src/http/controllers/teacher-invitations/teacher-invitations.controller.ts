import type { Request } from "express";
import { Body, CurrentUser, Get, Header, HttpCode, JsonController, Param, Post, Req } from "routing-controllers";
import { Service } from "typedi";
import {
  AcceptTeacherInvitationUseCase,
  CreateTeacherInvitationUseCase,
  GetTeacherInvitationContactsUseCase,
  ListTeacherInvitationsUseCase,
  ReissueTeacherInvitationUseCase,
  RevokeTeacherInvitationUseCase,
  ViewTeacherInvitationUseCase,
} from "../../../application/identity/teacher";
import { UserRole } from "../../../domain/identity/enums";
import { AcceptTeacherInvitationDto } from "../../dtos/accept-teacher-invitation.dto";
import { CreateInvitationDto } from "../../dtos/create-invitation.dto";
import { GetInvitationContactsDto } from "../../dtos/get-invitation-contacts.dto";
import { Authenticated, type AuthenticatedUser } from "../../middleware/authentication.middleware";
import { readQueryInteger, readQueryString } from "../../query";

@Service({ transient: true })
@JsonController("/teacher-invitations")
export class TeacherInvitationsController {
  constructor(
    private readonly createInvitation: CreateTeacherInvitationUseCase,
    private readonly listInvitations: ListTeacherInvitationsUseCase,
    private readonly viewInvitation: ViewTeacherInvitationUseCase,
    private readonly revokeInvitation: RevokeTeacherInvitationUseCase,
    private readonly reissueInvitation: ReissueTeacherInvitationUseCase,
    private readonly getContacts: GetTeacherInvitationContactsUseCase,
    private readonly acceptInvitation: AcceptTeacherInvitationUseCase,
  ) {}

  @Post()
  @Authenticated(UserRole.COORDINATOR)
  @HttpCode(201)
  @Header("Cache-Control", "no-store")
  create(
    @CurrentUser({ required: true }) user: AuthenticatedUser,
    @Body({ required: true }) body: CreateInvitationDto,
  ) {
    return this.createInvitation.execute({ coordinatorId: user.id, email: body.email, phone: body.phone });
  }

  @Get()
  @Authenticated(UserRole.COORDINATOR)
  @Header("Cache-Control", "no-store")
  list(@CurrentUser({ required: true }) user: AuthenticatedUser, @Req() request: Request) {
    return this.listInvitations.execute({
      coordinatorId: user.id,
      status: readQueryString(request.query, "status"),
      page: readQueryInteger(request.query, "page"),
      limit: readQueryInteger(request.query, "limit"),
    });
  }

  @Get("/:invitationId")
  @Authenticated(UserRole.COORDINATOR)
  @Header("Cache-Control", "no-store")
  view(@CurrentUser({ required: true }) user: AuthenticatedUser, @Param("invitationId") invitationId: string) {
    return this.viewInvitation.execute({ coordinatorId: user.id, invitationId });
  }

  @Post("/:invitationId/revoke")
  @Authenticated(UserRole.COORDINATOR)
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  revoke(@CurrentUser({ required: true }) user: AuthenticatedUser, @Param("invitationId") invitationId: string) {
    return this.revokeInvitation.execute({ coordinatorId: user.id, invitationId });
  }

  @Post("/:invitationId/reissue")
  @Authenticated(UserRole.COORDINATOR)
  @HttpCode(201)
  @Header("Cache-Control", "no-store")
  reissue(@CurrentUser({ required: true }) user: AuthenticatedUser, @Param("invitationId") invitationId: string) {
    return this.reissueInvitation.execute({ coordinatorId: user.id, invitationId });
  }

  @Post("/contacts")
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  contacts(@Body({ required: true }) body: GetInvitationContactsDto) {
    return this.getContacts.execute({ token: body.token });
  }

  @Post("/accept")
  @HttpCode(201)
  @Header("Cache-Control", "no-store")
  accept(@Body({ required: true }) body: AcceptTeacherInvitationDto) {
    return this.acceptInvitation.execute(body);
  }
}

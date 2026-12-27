import type { Request } from "express";
import { Body, CurrentUser, Get, Header, HttpCode, JsonController, Param, Post, Req } from "routing-controllers";
import { Service } from "typedi";
import {
  CreateClassGroupUseCase,
  ListClassGroupsUseCase,
  ViewClassGroupUseCase,
} from "../../../application/academic/class-group";
import { UserRole } from "../../../domain/identity/enums";
import { CreateClassGroupDto } from "../../dtos/create-class-group.dto";
import { Authenticated, type AuthenticatedUser } from "../../middleware/authentication.middleware";
import { readQueryString } from "../../query";

@Service({ transient: true })
@JsonController("/class-groups")
@Authenticated(UserRole.COORDINATOR)
export class ClassGroupsController {
  constructor(
    private readonly createGroup: CreateClassGroupUseCase,
    private readonly listGroups: ListClassGroupsUseCase,
    private readonly viewGroup: ViewClassGroupUseCase,
  ) {}

  @Post()
  @HttpCode(201)
  @Header("Cache-Control", "no-store")
  create(
    @CurrentUser({ required: true }) user: AuthenticatedUser,
    @Body({ required: true }) body: CreateClassGroupDto,
  ) {
    return this.createGroup.execute({ coordinatorId: user.id, schoolYear: body.schoolYear });
  }

  @Get()
  @Header("Cache-Control", "no-store")
  list(@CurrentUser({ required: true }) user: AuthenticatedUser, @Req() request: Request) {
    return this.listGroups.execute({ coordinatorId: user.id, search: readQueryString(request.query, "search") });
  }

  @Get("/:classGroupId")
  @Header("Cache-Control", "no-store")
  view(@CurrentUser({ required: true }) user: AuthenticatedUser, @Param("classGroupId") classGroupId: string) {
    return this.viewGroup.execute({ coordinatorId: user.id, classGroupId });
  }
}

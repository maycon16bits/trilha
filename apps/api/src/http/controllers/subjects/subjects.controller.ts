import type { Request } from "express";
import {
  Body,
  CurrentUser,
  Delete,
  Get,
  Header,
  HttpCode,
  JsonController,
  OnUndefined,
  Param,
  Patch,
  Post,
  Req,
} from "routing-controllers";
import { Service } from "typedi";
import {
  CreateSubjectUseCase,
  DeleteSubjectUseCase,
  ListSubjectsUseCase,
  UpdateSubjectUseCase,
} from "../../../application/academic/subject";
import { UserRole } from "../../../domain/identity/enums";
import { CreateSubjectDto } from "../../dtos/create-subject.dto";
import { UpdateSubjectDto } from "../../dtos/update-subject.dto";
import { Authenticated, type AuthenticatedUser } from "../../middleware/authentication.middleware";
import { readQueryString } from "../../query";

@Service({ transient: true })
@JsonController("/subjects")
@Authenticated(UserRole.COORDINATOR)
export class SubjectsController {
  constructor(
    private readonly createSubject: CreateSubjectUseCase,
    private readonly listSubjects: ListSubjectsUseCase,
    private readonly updateSubject: UpdateSubjectUseCase,
    private readonly deleteSubject: DeleteSubjectUseCase,
  ) {}

  @Post()
  @HttpCode(201)
  @Header("Cache-Control", "no-store")
  create(@CurrentUser({ required: true }) user: AuthenticatedUser, @Body({ required: true }) body: CreateSubjectDto) {
    return this.createSubject.execute({ coordinatorId: user.id, name: body.name, allowsEssay: body.allowsEssay });
  }

  @Get()
  @Header("Cache-Control", "no-store")
  list(@CurrentUser({ required: true }) user: AuthenticatedUser, @Req() request: Request) {
    return this.listSubjects.execute({ coordinatorId: user.id, search: readQueryString(request.query, "search") });
  }

  @Patch("/:subjectId")
  @Header("Cache-Control", "no-store")
  update(
    @CurrentUser({ required: true }) user: AuthenticatedUser,
    @Param("subjectId") subjectId: string,
    @Body({ required: true }) body: UpdateSubjectDto,
  ) {
    return this.updateSubject.execute({
      coordinatorId: user.id,
      subjectId,
      name: body.name,
      allowsEssay: body.allowsEssay,
    });
  }

  @Delete("/:subjectId")
  @OnUndefined(204)
  @Header("Cache-Control", "no-store")
  delete(@CurrentUser({ required: true }) user: AuthenticatedUser, @Param("subjectId") subjectId: string) {
    return this.deleteSubject.execute({ coordinatorId: user.id, subjectId });
  }
}

import { Body, CurrentUser, Get, Header, HttpCode, JsonController, Param, Patch, Post } from "routing-controllers";
import { Service } from "typedi";
import {
  AssignClassSubjectUseCase,
  ChangeClassSubjectTeacherUseCase,
  ListClassSubjectsUseCase,
} from "../../../application/academic/class-subject";
import { UserRole } from "../../../domain/identity/enums";
import { AssignClassSubjectDto } from "../../dtos/assign-class-subject.dto";
import { ChangeClassSubjectTeacherDto } from "../../dtos/change-class-subject-teacher.dto";
import { Authenticated, type AuthenticatedUser } from "../../middleware/authentication.middleware";

@Service({ transient: true })
@JsonController("/class-groups/:classGroupId/subjects")
@Authenticated(UserRole.COORDINATOR)
export class ClassSubjectsController {
  constructor(
    private readonly assignSubject: AssignClassSubjectUseCase,
    private readonly listSubjects: ListClassSubjectsUseCase,
    private readonly changeTeacher: ChangeClassSubjectTeacherUseCase,
  ) {}

  @Post()
  @HttpCode(201)
  @Header("Cache-Control", "no-store")
  assign(
    @CurrentUser({ required: true }) user: AuthenticatedUser,
    @Param("classGroupId") classGroupId: string,
    @Body({ required: true }) body: AssignClassSubjectDto,
  ) {
    return this.assignSubject.execute({
      coordinatorId: user.id,
      classGroupId,
      subjectId: body.subjectId,
      teacherId: body.teacherId,
    });
  }

  @Get()
  @Header("Cache-Control", "no-store")
  list(@CurrentUser({ required: true }) user: AuthenticatedUser, @Param("classGroupId") classGroupId: string) {
    return this.listSubjects.execute({ coordinatorId: user.id, classGroupId });
  }

  @Patch("/:classSubjectId")
  @Header("Cache-Control", "no-store")
  change(
    @CurrentUser({ required: true }) user: AuthenticatedUser,
    @Param("classGroupId") classGroupId: string,
    @Param("classSubjectId") classSubjectId: string,
    @Body({ required: true }) body: ChangeClassSubjectTeacherDto,
  ) {
    return this.changeTeacher.execute({
      coordinatorId: user.id,
      classGroupId,
      classSubjectId,
      teacherId: body.teacherId,
    });
  }
}

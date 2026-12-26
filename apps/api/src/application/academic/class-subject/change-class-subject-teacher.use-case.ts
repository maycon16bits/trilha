import { Inject, Service } from "typedi";
import type { ClassSubjectTransaction } from "../../../domain/academic/repositories/class-subject-transaction";
import { ClassSubjectNotFoundError } from "../../../domain/errors";
import type { UserRepository } from "../../../domain/identity/repositories";
import { requireActiveCoordinator } from "../../identity/require-active-coordinator";
import { CLASS_SUBJECT_TRANSACTION, USER_REPOSITORY } from "../../tokens";
import { classSubjectData, requireActiveClassGroup, requireActiveTeacher, requiredId } from "./class-subject-access";

interface ChangeClassSubjectTeacherInput {
  coordinatorId: string;
  classGroupId: string;
  classSubjectId: string;
  teacherId: string;
}

@Service()
export class ChangeClassSubjectTeacherUseCase {
  constructor(
    @Inject(USER_REPOSITORY) private readonly users: Pick<UserRepository, "findById">,
    @Inject(CLASS_SUBJECT_TRANSACTION) private readonly transaction: ClassSubjectTransaction,
  ) {}

  async execute(input: ChangeClassSubjectTeacherInput) {
    await requireActiveCoordinator(input?.coordinatorId, this.users);
    const classGroupId = requiredId(input.classGroupId);
    const classSubjectId = requiredId(input.classSubjectId);
    const teacherId = requiredId(input.teacherId);

    return this.transaction.run({ classGroupId, teacherId }, async (repositories) => {
      await requireActiveClassGroup(classGroupId, repositories.groups);
      const link = await repositories.links.findById(classSubjectId);
      if (!link || !link.classGroupId.equals(classGroupId)) throw new ClassSubjectNotFoundError();
      await requireActiveTeacher(teacherId, repositories);

      if (link.changeTeacher(teacherId)) await repositories.links.updateTeacher(link);
      return classSubjectData(link);
    });
  }
}

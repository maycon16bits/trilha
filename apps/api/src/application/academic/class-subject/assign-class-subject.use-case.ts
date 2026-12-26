import { Inject, Service } from "typedi";
import { ClassSubject } from "../../../domain/academic/entities/class-subject.entity";
import type { ClassSubjectTransaction } from "../../../domain/academic/repositories/class-subject-transaction";
import { ClassSubjectAlreadyExistsError } from "../../../domain/errors";
import type { UserRepository } from "../../../domain/identity/repositories";
import { requireActiveCoordinator } from "../../identity/require-active-coordinator";
import { CLASS_SUBJECT_TRANSACTION, USER_REPOSITORY } from "../../tokens";
import {
  classSubjectData,
  requireActiveClassGroup,
  requireActiveSubject,
  requireActiveTeacher,
  requiredId,
} from "./class-subject-access";

interface AssignClassSubjectInput {
  coordinatorId: string;
  classGroupId: string;
  subjectId: string;
  teacherId: string;
}

@Service()
export class AssignClassSubjectUseCase {
  constructor(
    @Inject(USER_REPOSITORY) private readonly users: Pick<UserRepository, "findById">,
    @Inject(CLASS_SUBJECT_TRANSACTION) private readonly transaction: ClassSubjectTransaction,
  ) {}

  async execute(input: AssignClassSubjectInput) {
    await requireActiveCoordinator(input?.coordinatorId, this.users);
    const classGroupId = requiredId(input.classGroupId);
    const subjectId = requiredId(input.subjectId);
    const teacherId = requiredId(input.teacherId);

    return this.transaction.run({ classGroupId, subjectId, teacherId }, async (repositories) => {
      const { groups, subjects, links } = repositories;
      await requireActiveClassGroup(classGroupId, groups);
      await requireActiveSubject(subjectId, subjects);
      await requireActiveTeacher(teacherId, repositories);
      if (await links.findByClassGroupAndSubject(classGroupId, subjectId)) throw new ClassSubjectAlreadyExistsError();

      const link = ClassSubject.create({ classGroupId, subjectId, teacherId });
      await links.create(link);
      return classSubjectData(link);
    });
  }
}

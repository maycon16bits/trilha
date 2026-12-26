import { Inject, Service } from "typedi";
import { subjectNameKey } from "../../../domain/academic/entities/subject.entity";
import type { SubjectRepository } from "../../../domain/academic/repositories/subject.repository";
import type { UserRepository } from "../../../domain/identity/repositories";
import { requireActiveCoordinator } from "../../identity/require-active-coordinator";
import { SUBJECT_REPOSITORY, USER_REPOSITORY } from "../../tokens";
import { subjectDetails } from "./subject-details";

interface ListSubjectsInput {
  coordinatorId: string;
  search?: string;
}

@Service()
export class ListSubjectsUseCase {
  constructor(
    @Inject(USER_REPOSITORY) private readonly users: Pick<UserRepository, "findById">,
    @Inject(SUBJECT_REPOSITORY) private readonly subjects: Pick<SubjectRepository, "findAll">,
  ) {}

  async execute({ coordinatorId, search = "" }: ListSubjectsInput) {
    await requireActiveCoordinator(coordinatorId, this.users);
    const term = subjectNameKey(search);
    const subjects = await this.subjects.findAll();
    const items = subjects
      .filter(({ subject }) => subjectNameKey(subject.name).includes(term))
      .map(({ subject, usage }) => ({
        ...subjectDetails(subject),
        classGroupsCount: usage.classGroupsCount,
        canDelete: usage.classGroupsCount === 0 && usage.topicsCount === 0 && usage.questionsCount === 0,
      }))
      .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));

    return { items };
  }
}

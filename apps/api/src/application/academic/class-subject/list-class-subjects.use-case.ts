import { Inject, Service } from "typedi";
import type { ClassGroupRepository } from "../../../domain/academic/repositories/class-group.repository";
import type { ClassSubjectRepository } from "../../../domain/academic/repositories/class-subject.repository";
import { ClassGroupNotFoundError } from "../../../domain/errors";
import type { UserRepository } from "../../../domain/identity/repositories";
import { requireActiveCoordinator } from "../../identity/require-active-coordinator";
import { CLASS_GROUP_REPOSITORY, CLASS_SUBJECT_REPOSITORY, USER_REPOSITORY } from "../../tokens";
import { requiredId } from "./class-subject-access";

interface ListClassSubjectsInput {
  coordinatorId: string;
  classGroupId: string;
}

@Service()
export class ListClassSubjectsUseCase {
  constructor(
    @Inject(USER_REPOSITORY) private readonly users: Pick<UserRepository, "findById">,
    @Inject(CLASS_GROUP_REPOSITORY) private readonly groups: Pick<ClassGroupRepository, "findById">,
    @Inject(CLASS_SUBJECT_REPOSITORY) private readonly links: Pick<ClassSubjectRepository, "findByClassGroupId">,
  ) {}

  async execute(input: ListClassSubjectsInput) {
    await requireActiveCoordinator(input?.coordinatorId, this.users);
    const classGroupId = requiredId(input.classGroupId);
    if (!(await this.groups.findById(classGroupId))) throw new ClassGroupNotFoundError();

    const items = await this.links.findByClassGroupId(classGroupId);
    items.sort((a, b) => a.subject.name.localeCompare(b.subject.name, "pt-BR"));
    return { items };
  }
}

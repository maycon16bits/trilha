import { Inject, Service } from "typedi";
import type { SubjectRepository } from "../../../domain/academic/repositories/subject.repository";
import { SubjectInUseError, SubjectNotFoundError } from "../../../domain/errors";
import type { UserRepository } from "../../../domain/identity/repositories";
import { UniqueEntityId } from "../../../domain/shared/unique-entity-id";
import { requireActiveCoordinator } from "../../identity/require-active-coordinator";
import { SUBJECT_REPOSITORY, USER_REPOSITORY } from "../../tokens";

interface DeleteSubjectInput {
  coordinatorId: string;
  subjectId: string;
}

@Service()
export class DeleteSubjectUseCase {
  constructor(
    @Inject(USER_REPOSITORY) private readonly users: Pick<UserRepository, "findById">,
    @Inject(SUBJECT_REPOSITORY) private readonly subjects: Pick<SubjectRepository, "findById" | "hasLinks" | "delete">,
  ) {}

  async execute({ coordinatorId, subjectId }: DeleteSubjectInput): Promise<void> {
    await requireActiveCoordinator(coordinatorId, this.users);
    const id = new UniqueEntityId(subjectId);
    if (!(await this.subjects.findById(id))) throw new SubjectNotFoundError();
    if (await this.subjects.hasLinks(id)) throw new SubjectInUseError();

    await this.subjects.delete(id);
  }
}

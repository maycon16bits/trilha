import { Inject, Service } from "typedi";
import type { SubjectRepository } from "../../../domain/academic/repositories/subject.repository";
import { BadRequestError, SubjectAlreadyExistsError, SubjectNotFoundError } from "../../../domain/errors";
import type { UserRepository } from "../../../domain/identity/repositories";
import { UniqueEntityId } from "../../../domain/shared/unique-entity-id";
import { requireActiveCoordinator } from "../../identity/require-active-coordinator";
import { SUBJECT_REPOSITORY, USER_REPOSITORY } from "../../tokens";
import { subjectDetails } from "./subject-details";

interface UpdateSubjectInput {
  coordinatorId: string;
  subjectId: string;
  name?: string;
  allowsEssay?: boolean;
}

@Service()
export class UpdateSubjectUseCase {
  constructor(
    @Inject(USER_REPOSITORY) private readonly users: Pick<UserRepository, "findById">,
    @Inject(SUBJECT_REPOSITORY) private readonly subjects: Pick<SubjectRepository, "findById" | "findByName" | "update">,
  ) {}

  async execute({ coordinatorId, subjectId, name, allowsEssay }: UpdateSubjectInput) {
    await requireActiveCoordinator(coordinatorId, this.users);
    const subject = await this.subjects.findById(new UniqueEntityId(subjectId));
    if (!subject) throw new SubjectNotFoundError();
    if (name === undefined && allowsEssay === undefined) {
      throw new BadRequestError("Informe o nome ou a permissão de redação");
    }

    if (name !== undefined) {
      subject.rename(name);
      const existing = await this.subjects.findByName(subject.name);
      if (existing && !existing.id.equals(subject.id)) throw new SubjectAlreadyExistsError();
    }
    if (allowsEssay !== undefined) subject.setAllowsEssay(allowsEssay);

    const updated = await this.subjects.update(subject.id, {
      ...(name !== undefined && { name: subject.name }),
      ...(allowsEssay !== undefined && { allowsEssay: subject.allowsEssay }),
    });
    return subjectDetails(updated);
  }
}

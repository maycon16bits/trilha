import { Inject, Service } from "typedi";
import { Subject } from "../../../domain/academic/entities/subject.entity";
import type { SubjectRepository } from "../../../domain/academic/repositories/subject.repository";
import { SubjectAlreadyExistsError } from "../../../domain/errors";
import type { UserRepository } from "../../../domain/identity/repositories";
import { requireActiveCoordinator } from "../../identity/require-active-coordinator";
import { SUBJECT_REPOSITORY, USER_REPOSITORY } from "../../tokens";
import { subjectDetails } from "./subject-details";

interface CreateSubjectInput {
  coordinatorId: string;
  name: string;
  allowsEssay?: boolean;
}

@Service()
export class CreateSubjectUseCase {
  constructor(
    @Inject(USER_REPOSITORY) private readonly users: Pick<UserRepository, "findById">,
    @Inject(SUBJECT_REPOSITORY) private readonly subjects: Pick<SubjectRepository, "create" | "findByName">,
  ) {}

  async execute({ coordinatorId, name, allowsEssay }: CreateSubjectInput) {
    await requireActiveCoordinator(coordinatorId, this.users);
    const subject = Subject.create({ name, allowsEssay }, new Date());
    if (await this.subjects.findByName(subject.name)) throw new SubjectAlreadyExistsError();

    await this.subjects.create(subject);
    return subjectDetails(subject);
  }
}

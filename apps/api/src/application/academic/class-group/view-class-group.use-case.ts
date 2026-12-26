import { Inject, Service } from "typedi";
import type { ClassGroupRepository } from "../../../domain/academic/repositories/class-group.repository";
import { BadRequestError, ClassGroupNotFoundError } from "../../../domain/errors";
import type { UserRepository } from "../../../domain/identity/repositories";
import { UniqueEntityId } from "../../../domain/shared/unique-entity-id";
import { requireActiveCoordinator } from "../../identity/require-active-coordinator";
import { CLASS_GROUP_REPOSITORY, USER_REPOSITORY } from "../../tokens";
import { classGroupSummary, schoolYearInRecife } from "./class-group-details";

interface ViewClassGroupInput {
  coordinatorId: string;
  classGroupId: string;
}

@Service()
export class ViewClassGroupUseCase {
  constructor(
    @Inject(USER_REPOSITORY) private readonly users: Pick<UserRepository, "findById">,
    @Inject(CLASS_GROUP_REPOSITORY) private readonly groups: Pick<ClassGroupRepository, "findDetailsById">,
  ) {}

  async execute(input: ViewClassGroupInput, now = new Date()) {
    await requireActiveCoordinator(input?.coordinatorId, this.users);
    if (typeof input.classGroupId !== "string") throw new BadRequestError("Informe o ID da turma");
    const id = new UniqueEntityId(input.classGroupId);
    const details = await this.groups.findDetailsById(id);
    if (!details) throw new ClassGroupNotFoundError();

    return { ...classGroupSummary(details, schoolYearInRecife(now)), createdAt: details.classGroup.createdAt };
  }
}

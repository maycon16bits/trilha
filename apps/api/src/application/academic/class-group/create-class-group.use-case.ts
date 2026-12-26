import { Inject, Service } from "typedi";
import { ClassGroup } from "../../../domain/academic/entities/class-group.entity";
import type { ClassGroupRepository } from "../../../domain/academic/repositories/class-group.repository";
import { ClassGroupAlreadyExistsError } from "../../../domain/errors";
import type { UserRepository } from "../../../domain/identity/repositories";
import { requireActiveCoordinator } from "../../identity/require-active-coordinator";
import { CLASS_GROUP_REPOSITORY, USER_REPOSITORY } from "../../tokens";
import { classGroupData } from "./class-group-details";

interface CreateClassGroupInput {
  coordinatorId: string;
  schoolYear: number;
}

@Service()
export class CreateClassGroupUseCase {
  constructor(
    @Inject(USER_REPOSITORY) private readonly users: Pick<UserRepository, "findById">,
    @Inject(CLASS_GROUP_REPOSITORY)
    private readonly groups: Pick<ClassGroupRepository, "create" | "findBySchoolYear">,
  ) {}

  async execute(input: CreateClassGroupInput, now = new Date()) {
    await requireActiveCoordinator(input?.coordinatorId, this.users);
    const group = ClassGroup.create({ schoolYear: input.schoolYear }, now);
    if (await this.groups.findBySchoolYear(group.schoolYear)) {
      throw new ClassGroupAlreadyExistsError(group.schoolYear);
    }

    await this.groups.create(group);
    return { ...classGroupData(group), createdAt: group.createdAt };
  }
}

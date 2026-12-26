import { Inject, Service } from "typedi";
import { subjectNameKey } from "../../../domain/academic/entities/subject.entity";
import type {
  ClassGroupDetails,
  ClassGroupRepository,
} from "../../../domain/academic/repositories/class-group.repository";
import { BadRequestError } from "../../../domain/errors";
import type { UserRepository } from "../../../domain/identity/repositories";
import { requireActiveCoordinator } from "../../identity/require-active-coordinator";
import { CLASS_GROUP_REPOSITORY, USER_REPOSITORY } from "../../tokens";
import { classGroupSummary, schoolYearInRecife } from "./class-group-details";

interface ListClassGroupsInput {
  coordinatorId: string;
  search?: string;
}

@Service()
export class ListClassGroupsUseCase {
  constructor(
    @Inject(USER_REPOSITORY) private readonly users: Pick<UserRepository, "findById">,
    @Inject(CLASS_GROUP_REPOSITORY) private readonly groups: Pick<ClassGroupRepository, "findAll">,
  ) {}

  async execute(input: ListClassGroupsInput, now = new Date()) {
    await requireActiveCoordinator(input?.coordinatorId, this.users);
    const { search = "" } = input;
    if (typeof search !== "string") throw new BadRequestError("Informe um texto para a busca de turmas");

    const term = subjectNameKey(search);
    const currentYear = schoolYearInRecife(now);
    const groups = await this.groups.findAll();
    const items = groups
      .filter((group) => this.matchesSearch(group, term))
      .map((group) => classGroupSummary(group, currentYear))
      .sort((a, b) => b.schoolYear - a.schoolYear);

    return { items };
  }

  private matchesSearch({ classGroup, subjectNames }: ClassGroupDetails, term: string): boolean {
    if (!term || String(classGroup.schoolYear).includes(term)) return true;
    return subjectNames.some((name) => subjectNameKey(name).includes(term));
  }
}

import { Inject, Service } from "typedi";
import type { UserRepository } from "../../../domain/identity/repositories";
import { USER_REPOSITORY } from "../../tokens";
import { requireActiveCoordinator } from "../require-active-coordinator";

@Service()
export class ListActiveTeachersUseCase {
  constructor(
    @Inject(USER_REPOSITORY) private readonly users: Pick<UserRepository, "findById" | "findActiveTeachers">,
  ) {}

  async execute(input: { coordinatorId: string }) {
    await requireActiveCoordinator(input?.coordinatorId, this.users);
    const teachers = await this.users.findActiveTeachers();
    const items = teachers
      .map(({ id, name }) => ({ teacherId: id, name }))
      .sort((a, b) => a.name.localeCompare(b.name, "pt-BR") || a.teacherId.localeCompare(b.teacherId));
    return { items };
  }
}

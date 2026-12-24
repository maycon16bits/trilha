import { Inject, Service } from "typedi";
import { STAFF_PROFILE_REPOSITORY, USER_REPOSITORY } from "../../tokens";
import { TeacherProfileNotFoundError } from "../../../domain/errors/teacher-profile-not-found.error";
import { UnauthorizedError } from "../../../domain/errors/unauthorized.error";
import { UserRole, UserStatus } from "../../../domain/identity/enums";
import type { StaffProfileRepository, UserRepository } from "../../../domain/identity/repositories";
import { UniqueEntityId } from "../../../domain/shared/unique-entity-id";

@Service()
export class ViewMyTeacherProfileUseCase {
  constructor(
    @Inject(USER_REPOSITORY) private readonly users: Pick<UserRepository, "findById">,
    @Inject(STAFF_PROFILE_REPOSITORY) private readonly staffProfiles: Pick<StaffProfileRepository, "findById">,
  ) {}

  async execute({ userId }: { userId: string }) {
    const id = new UniqueEntityId(userId);
    const user = await this.users.findById(id);
    if (user?.role !== UserRole.TEACHER || user.status !== UserStatus.ACTIVE) {
      throw new UnauthorizedError("Apenas professores com conta ativa podem consultar o próprio perfil");
    }

    const profile = await this.staffProfiles.findById(id);
    if (!profile) throw new TeacherProfileNotFoundError();

    return {
      userId: user.id.toString(),
      name: user.name,
      email: user.email.value,
      phone: user.phone.value,
      role: user.role,
    };
  }
}

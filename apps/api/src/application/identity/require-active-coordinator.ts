import { UnauthorizedError } from "../../domain/errors/unauthorized.error";
import { UserRole, UserStatus } from "../../domain/identity/enums";
import type { UserRepository } from "../../domain/identity/repositories";
import { UniqueEntityId } from "../../domain/shared/unique-entity-id";

export async function requireActiveCoordinator(coordinatorId: string, users: Pick<UserRepository, "findById">) {
  if (!coordinatorId) throw new UnauthorizedError("Coordenador não identificado");
  const id = new UniqueEntityId(coordinatorId);
  const coordinator = await users.findById(id);
  if (coordinator?.role !== UserRole.COORDINATOR || coordinator.status !== UserStatus.ACTIVE) {
    throw new UnauthorizedError("Apenas coordenadores ativos podem realizar esta operação");
  }
  return id;
}

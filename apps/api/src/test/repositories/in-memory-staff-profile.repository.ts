import { ConflictError } from "../../domain/errors/conflict.error";
import type { StaffProfile } from "../../domain/identity/entities";
import type { StaffProfileRepository } from "../../domain/identity/repositories";
import type { UniqueEntityId } from "../../domain/shared/unique-entity-id";

export class InMemoryStaffProfileRepository implements Pick<StaffProfileRepository, "findById" | "add"> {
  private readonly profiles = new Map<string, StaffProfile>();

  async findById(id: UniqueEntityId): Promise<StaffProfile | null> {
    return this.profiles.get(id.toString()) ?? null;
  }

  async add(profile: StaffProfile): Promise<void> {
    const id = profile.id.toString();
    if (this.profiles.has(id)) {
      throw new ConflictError("Já existe um perfil de equipe para esta conta", "STAFF_PROFILE_ALREADY_EXISTS");
    }
    this.profiles.set(id, profile);
  }

  remove(id: UniqueEntityId): void {
    this.profiles.delete(id.toString());
  }
}

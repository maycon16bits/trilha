import { ConflictError } from "../../domain/errors/conflict.error";
import { User } from "../../domain/identity/entities/user.entity";
import type { StaffProfileRepository } from "../../domain/identity/repositories";
import type {
  ActiveTeacherSummary,
  StudentAccountSummary,
  UserRepository,
} from "../../domain/identity/repositories/user.repository";
import { UserRole, UserStatus } from "../../domain/identity/enums";
import type { Email } from "../../domain/identity/value-objects";
import type { UniqueEntityId } from "../../domain/shared/unique-entity-id";

function copy(user: User, passwordHash = user.passwordHash): User {
  return User.restore(
    {
      name: user.name,
      email: user.email,
      passwordHash,
      role: user.role,
      status: user.status,
      phone: user.phone,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    },
    user.id,
  );
}

export class InMemoryUserRepository implements UserRepository {
  private readonly users = new Map<string, User>();

  constructor(private readonly staff?: Pick<StaffProfileRepository, "findById">) {}

  async findActiveTeachers(): Promise<ActiveTeacherSummary[]> {
    const items: ActiveTeacherSummary[] = [];
    for (const user of this.users.values()) {
      if (user.role !== UserRole.TEACHER || user.status !== UserStatus.ACTIVE) continue;
      if (await this.staff?.findById(user.id)) items.push({ id: user.id.toString(), name: user.name });
    }
    return items;
  }

  async findStudentAccountsByIds(ids: readonly string[]): Promise<StudentAccountSummary[]> {
    const selected = new Set(ids);
    return [...this.users.values()]
      .filter((user) => user.role === UserRole.STUDENT && selected.has(user.id.toString()))
      .map((user) => ({ id: user.id.toString(), name: user.name, email: user.email.value }));
  }

  async findById(id: UniqueEntityId): Promise<User | null> {
    const user = this.users.get(id.toString());
    return user ? copy(user) : null;
  }

  async findByEmail(email: Email): Promise<User | null> {
    const user = this.userWithEmail(email);
    return user ? copy(user) : null;
  }

  async existsByEmail(email: Email): Promise<boolean> {
    return this.userWithEmail(email) !== undefined;
  }

  async add(user: User): Promise<void> {
    const id = user.id.toString();
    if (this.users.has(id) || this.userWithEmail(user.email)) {
      throw new ConflictError("User already exists", "USER_ALREADY_EXISTS");
    }
    this.users.set(id, copy(user));
  }

  async replacePasswordHash(id: UniqueEntityId, previous: string, replacement: string): Promise<boolean> {
    const user = this.users.get(id.toString());
    if (user?.status !== UserStatus.ACTIVE || user.passwordHash !== previous) return false;
    this.users.set(id.toString(), copy(user, replacement));
    return true;
  }

  async save(user: User): Promise<void> {
    const id = user.id.toString();
    const stored = this.users.get(id);
    if (!stored) {
      throw new ConflictError("User not found for update", "USER_UPDATE_CONFLICT");
    }
    this.users.set(
      id,
      User.restore(
        {
          name: stored.name,
          email: stored.email,
          passwordHash: stored.passwordHash,
          role: stored.role,
          phone: stored.phone,
          status: user.status,
          createdAt: stored.createdAt,
          updatedAt: user.updatedAt,
        },
        stored.id,
      ),
    );
  }

  saveCorrectedName(id: UniqueEntityId, name: string, now: Date): void {
    const stored = this.users.get(id.toString());
    if (!stored) throw new ConflictError("User not found for update", "USER_UPDATE_CONFLICT");
    stored.correctFullName(name, now);
  }

  remove(id: UniqueEntityId): void {
    this.users.delete(id.toString());
  }

  private userWithEmail(email: Email): User | undefined {
    return [...this.users.values()].find((user) => user.email.equals(email));
  }
}

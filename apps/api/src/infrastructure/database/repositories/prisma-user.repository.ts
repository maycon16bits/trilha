import { Inject, Service } from "typedi";
import { PRISMA } from "../tokens";
import { ConflictError } from "../../../domain/errors/conflict.error";
import type { User } from "../../../domain/identity/entities/user.entity";
import type {
  ActiveTeacherSummary,
  StudentAccountSummary,
  UserRepository,
} from "../../../domain/identity/repositories/user.repository";
import { UserRole, UserStatus } from "../../../domain/identity/enums";
import type { Email } from "../../../domain/identity/value-objects";
import type { UniqueEntityId } from "../../../domain/shared/unique-entity-id";
import { Prisma } from "../../../generated/prisma/client";
import { userFromRow, userToRow } from "../mappers/user.mapper";

@Service()
export class PrismaUserRepository implements UserRepository {
  constructor(
    @Inject(PRISMA)
    private readonly prisma: {
      user: Pick<Prisma.TransactionClient["user"], "findMany" | "findUnique" | "create" | "updateMany">;
    },
  ) {}

  async findActiveTeachers(): Promise<ActiveTeacherSummary[]> {
    return this.prisma.user.findMany({
      where: { role: UserRole.TEACHER, status: UserStatus.ACTIVE, staffProfile: { isNot: null } },
      select: { id: true, name: true },
    });
  }

  async findStudentAccountsByIds(ids: readonly string[]): Promise<StudentAccountSummary[]> {
    if (ids.length === 0) return [];
    return this.prisma.user.findMany({
      where: { id: { in: [...ids] }, role: UserRole.STUDENT },
      select: { id: true, name: true, email: true },
    });
  }

  async findById(id: UniqueEntityId): Promise<User | null> {
    const row = await this.prisma.user.findUnique({ where: { id: id.toString() } });
    return row === null ? null : userFromRow(row);
  }

  async findByEmail(email: Email): Promise<User | null> {
    const row = await this.prisma.user.findUnique({ where: { email: email.value } });
    return row === null ? null : userFromRow(row);
  }

  async existsByEmail(email: Email): Promise<boolean> {
    const row = await this.prisma.user.findUnique({
      where: { email: email.value },
      select: { id: true },
    });
    return row !== null;
  }

  async add(user: User): Promise<void> {
    try {
      await this.prisma.user.create({ data: userToRow(user) });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new ConflictError("User already exists", "USER_ALREADY_EXISTS");
      }
      throw error;
    }
  }

  async replacePasswordHash(id: UniqueEntityId, previous: string, replacement: string): Promise<boolean> {
    const result = await this.prisma.user.updateMany({
      where: { id: id.toString(), passwordHash: previous, status: "ACTIVE" },
      data: { passwordHash: replacement },
    });
    return result.count === 1;
  }

  async save(user: User): Promise<void> {
    const { count } = await this.prisma.user.updateMany({
      where: { id: user.id.toString() },
      data: { status: user.status, updatedAt: user.updatedAt },
    });
    if (count === 0) {
      throw new ConflictError("User not found for update", "USER_UPDATE_CONFLICT");
    }
  }
}

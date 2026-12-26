import type { UniqueEntityId } from "../../shared/unique-entity-id";
import type { User } from "../entities/user.entity";
import type { Email } from "../value-objects";

export interface ActiveTeacherSummary {
  id: string;
  name: string;
}

export interface StudentAccountSummary {
  id: string;
  name: string;
  email: string;
}

export interface UserRepository {
  findActiveTeachers(): Promise<ActiveTeacherSummary[]>;
  findStudentAccountsByIds(ids: readonly string[]): Promise<StudentAccountSummary[]>;
  findById(id: UniqueEntityId): Promise<User | null>;
  findByEmail(email: Email): Promise<User | null>;
  existsByEmail(email: Email): Promise<boolean>;
  add(user: User): Promise<void>;
  replacePasswordHash(id: UniqueEntityId, previous: string, replacement: string): Promise<boolean>;
  save(user: User): Promise<void>;
}

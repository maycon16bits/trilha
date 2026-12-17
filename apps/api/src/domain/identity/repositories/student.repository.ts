import type { UniqueEntityId } from "../../shared/unique-entity-id";
import type { Student } from "../entities/student.entity";

export type StudentApplicationSummary = {
  userId: string;
  approvalStatus: Student["approvalStatus"];
  createdAt: Date;
};

export interface StudentRepository {
  findApplicationSummaries(): Promise<StudentApplicationSummary[]>;
  findById(id: UniqueEntityId): Promise<Student | null>;

  add(student: Student): Promise<void>;
  /** Aprovação, rejeição e demais mudanças. */
  save(student: Student): Promise<void>;
}

import type { UserStatus } from "../../identity/enums";
import type { UniqueEntityId } from "../../shared/unique-entity-id";
import type { ClassSubject } from "../entities/class-subject.entity";

export interface ClassSubjectSummary {
  classSubjectId: string;
  subject: { subjectId: string; name: string; allowsEssay: boolean };
  teacher: { teacherId: string; name: string; status: UserStatus };
}

export interface ClassSubjectRepository {
  create(link: ClassSubject): Promise<void>;
  findById(id: UniqueEntityId): Promise<ClassSubject | null>;
  findByClassGroupAndSubject(classGroupId: UniqueEntityId, subjectId: UniqueEntityId): Promise<ClassSubject | null>;
  findByClassGroupId(classGroupId: UniqueEntityId): Promise<ClassSubjectSummary[]>;
  updateTeacher(link: ClassSubject): Promise<void>;
}

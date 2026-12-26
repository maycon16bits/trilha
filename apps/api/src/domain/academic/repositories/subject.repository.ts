import type { UniqueEntityId } from "../../shared/unique-entity-id";
import type { Subject } from "../entities/subject.entity";

export interface SubjectUsage {
  classGroupsCount: number;
  topicsCount: number;
  questionsCount: number;
}

export type SubjectChanges = Partial<Pick<Subject, "name" | "allowsEssay">>;

export interface SubjectRepository {
  create(subject: Subject): Promise<void>;
  findById(id: UniqueEntityId): Promise<Subject | null>;
  findByName(name: string): Promise<Subject | null>;
  findAll(): Promise<Array<{ subject: Subject; usage: SubjectUsage }>>;
  hasLinks(id: UniqueEntityId): Promise<boolean>;
  update(id: UniqueEntityId, changes: SubjectChanges): Promise<Subject>;
  delete(id: UniqueEntityId): Promise<void>;
}

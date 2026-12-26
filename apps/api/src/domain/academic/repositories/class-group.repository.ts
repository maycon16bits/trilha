import type { UniqueEntityId } from "../../shared/unique-entity-id";
import type { ClassGroup } from "../entities/class-group.entity";

export interface ClassGroupDetails {
  classGroup: ClassGroup;
  subjectNames: string[];
  studentsCount: number;
}

export interface ClassGroupRepository {
  create(classGroup: ClassGroup): Promise<void>;
  findById(id: UniqueEntityId): Promise<ClassGroup | null>;
  findBySchoolYear(schoolYear: number): Promise<ClassGroup | null>;
  findAll(): Promise<ClassGroupDetails[]>;
  findDetailsById(id: UniqueEntityId): Promise<ClassGroupDetails | null>;
}

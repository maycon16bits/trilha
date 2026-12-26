import type { StaffProfileRepository, UserRepository } from "../../identity/repositories";
import type { UniqueEntityId } from "../../shared/unique-entity-id";
import type { ClassGroupRepository } from "./class-group.repository";
import type { ClassSubjectRepository } from "./class-subject.repository";
import type { SubjectRepository } from "./subject.repository";

export interface ClassSubjectReferences {
  classGroupId: UniqueEntityId;
  teacherId: UniqueEntityId;
  subjectId?: UniqueEntityId;
}

export interface ClassSubjectRepositories {
  groups: Pick<ClassGroupRepository, "findById">;
  subjects: Pick<SubjectRepository, "findById">;
  users: Pick<UserRepository, "findById">;
  staff: Pick<StaffProfileRepository, "findById">;
  links: ClassSubjectRepository;
}

export interface ClassSubjectTransaction {
  run<T>(references: ClassSubjectReferences, work: (repositories: ClassSubjectRepositories) => Promise<T>): Promise<T>;
}

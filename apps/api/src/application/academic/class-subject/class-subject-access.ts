import type { ClassSubject } from "../../../domain/academic/entities/class-subject.entity";
import type { ClassSubjectRepositories } from "../../../domain/academic/repositories/class-subject-transaction";
import {
  BadRequestError,
  ClassGroupClosedError,
  ClassGroupNotFoundError,
  SubjectInactiveError,
  SubjectNotFoundError,
  TeacherProfileNotFoundError,
  TeacherUnavailableError,
} from "../../../domain/errors";
import { UserRole, UserStatus } from "../../../domain/identity/enums";
import { UniqueEntityId } from "../../../domain/shared/unique-entity-id";

export function requiredId(value: string): UniqueEntityId {
  if (typeof value !== "string") throw new BadRequestError("Informe um identificador válido");
  return new UniqueEntityId(value.toLowerCase());
}

export async function requireActiveClassGroup(id: UniqueEntityId, groups: ClassSubjectRepositories["groups"]) {
  const group = await groups.findById(id);
  if (!group) throw new ClassGroupNotFoundError();
  if (group.isClosed()) throw new ClassGroupClosedError();
}

export async function requireActiveSubject(id: UniqueEntityId, subjects: ClassSubjectRepositories["subjects"]) {
  const subject = await subjects.findById(id);
  if (!subject) throw new SubjectNotFoundError();
  if (!subject.isActive) throw new SubjectInactiveError();
}

export async function requireActiveTeacher(id: UniqueEntityId, { users, staff }: ClassSubjectRepositories) {
  const user = await users.findById(id);
  if (!user) throw new TeacherProfileNotFoundError();
  if (user.role !== UserRole.TEACHER || user.status !== UserStatus.ACTIVE) throw new TeacherUnavailableError();
  if (!(await staff.findById(id))) throw new TeacherProfileNotFoundError();
}

export function classSubjectData(link: ClassSubject) {
  return {
    classSubjectId: link.id.toString(),
    classGroupId: link.classGroupId.toString(),
    subjectId: link.subjectId.toString(),
    teacherId: link.teacherId.toString(),
  };
}

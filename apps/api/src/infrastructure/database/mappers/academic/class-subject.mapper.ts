import { ClassSubject } from "../../../../domain/academic/entities/class-subject.entity";
import { UniqueEntityId } from "../../../../domain/shared/unique-entity-id";
import type { ClassSubject as ClassSubjectRow } from "../../../../generated/prisma/client";

export function classSubjectFromRow(row: ClassSubjectRow): ClassSubject {
  return ClassSubject.restore(
    {
      classGroupId: new UniqueEntityId(row.classGroupId),
      subjectId: new UniqueEntityId(row.subjectId),
      teacherId: new UniqueEntityId(row.teacherId),
    },
    new UniqueEntityId(row.id),
  );
}

export function classSubjectToRow(link: ClassSubject): ClassSubjectRow {
  return {
    id: link.id.toString(),
    classGroupId: link.classGroupId.toString(),
    subjectId: link.subjectId.toString(),
    teacherId: link.teacherId.toString(),
  };
}

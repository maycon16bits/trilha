import { Subject } from "../../../../domain/academic/entities/subject.entity";
import { UniqueEntityId } from "../../../../domain/shared/unique-entity-id";
import type { Subject as SubjectRow } from "../../../../generated/prisma/client";

export function subjectFromRow({ id, ...fields }: SubjectRow): Subject {
  return Subject.restore(fields, new UniqueEntityId(id));
}

export function subjectToRow(subject: Subject): SubjectRow {
  return {
    id: subject.id.toString(),
    name: subject.name,
    allowsEssay: subject.allowsEssay,
    isActive: subject.isActive,
    createdAt: subject.createdAt,
  };
}

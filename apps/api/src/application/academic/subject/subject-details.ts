import type { Subject } from "../../../domain/academic/entities/subject.entity";

export function subjectDetails(subject: Subject) {
  return {
    subjectId: subject.id.toString(),
    name: subject.name,
    allowsEssay: subject.allowsEssay,
    isActive: subject.isActive,
  };
}

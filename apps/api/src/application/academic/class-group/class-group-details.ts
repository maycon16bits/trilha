import type { ClassGroup } from "../../../domain/academic/entities/class-group.entity";
import type { ClassGroupDetails } from "../../../domain/academic/repositories/class-group.repository";

const RECIFE_YEAR = new Intl.DateTimeFormat("pt-BR", { year: "numeric", timeZone: "America/Recife" });

export function schoolYearInRecife(now: Date): number {
  return Number(RECIFE_YEAR.format(now));
}

export function classGroupData(group: ClassGroup) {
  return {
    classGroupId: group.id.toString(),
    name: group.name,
    schoolYear: group.schoolYear,
    status: group.status,
    closedAt: group.closedAt,
  };
}

export function classGroupSummary({ classGroup, subjectNames, studentsCount }: ClassGroupDetails, currentYear: number) {
  return {
    ...classGroupData(classGroup),
    isCurrentYear: classGroup.schoolYear === currentYear,
    subjectsCount: subjectNames.length,
    studentsCount,
  };
}

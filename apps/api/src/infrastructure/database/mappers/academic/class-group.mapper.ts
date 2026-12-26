import { ClassGroup } from "../../../../domain/academic/entities/class-group.entity";
import { ClassGroupStatus } from "../../../../domain/academic/enums/class-group-status.enum";
import { UniqueEntityId } from "../../../../domain/shared/unique-entity-id";
import type { ClassGroup as ClassGroupRow } from "../../../../generated/prisma/client";

export function classGroupFromRow({ id, status, ...fields }: ClassGroupRow): ClassGroup {
  return ClassGroup.restore({ ...fields, status: ClassGroupStatus[status] }, new UniqueEntityId(id));
}

export function classGroupToRow(group: ClassGroup): ClassGroupRow {
  return {
    id: group.id.toString(),
    name: group.name,
    schoolYear: group.schoolYear,
    status: group.status,
    closedAt: group.closedAt,
    createdAt: group.createdAt,
  };
}

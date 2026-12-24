import { StaffProfile } from "../../../domain/identity/entities/staff-profile.entity";
import { UniqueEntityId } from "../../../domain/shared/unique-entity-id";
import type { StaffProfile as StaffProfileRow } from "../../../generated/prisma/client";

export function staffProfileToRow(profile: StaffProfile): StaffProfileRow {
  const { id, ...fields } = profile.toJSON();
  return { userId: id, ...fields };
}

export function staffProfileFromRow({ userId, ...fields }: StaffProfileRow): StaffProfile {
  return StaffProfile.restore(fields, new UniqueEntityId(userId));
}

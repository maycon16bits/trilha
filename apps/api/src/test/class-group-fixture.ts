import { ClassGroup } from "../domain/academic/entities/class-group.entity";
import { ClassGroupStatus } from "../domain/academic/enums/class-group-status.enum";
import { User } from "../domain/identity/entities/user.entity";
import { UserRole } from "../domain/identity/enums";
import { UniqueEntityId } from "../domain/shared/unique-entity-id";
import { InMemoryClassGroupRepository } from "./repositories/in-memory-class-group.repository";
import { InMemoryStaffProfileRepository } from "./repositories/in-memory-staff-profile.repository";
import { InMemoryUserRepository } from "./repositories/in-memory-user.repository";

export const unauthorizedClassGroupActors = [
  [UserRole.STUDENT, false],
  [UserRole.TEACHER, false],
  [UserRole.COORDINATOR, true],
] as const;

export async function classGroupFixture(role = UserRole.COORDINATOR, inactive = false) {
  const now = new Date("2026-12-25T12:00:00Z");
  const staff = new InMemoryStaffProfileRepository();
  const users = new InMemoryUserRepository(staff);
  const groups = new InMemoryClassGroupRepository();
  const actor = User.create(
    { name: "Test User", email: "user@example.com", phone: "81999999999", role, passwordHash: "unused" },
    now,
  );
  if (inactive) actor.deactivate(now);
  await users.add(actor);

  async function seed(schoolYear: number, closed = false) {
    const group = ClassGroup.restore(
      {
        schoolYear,
        name: `Pré Universitário - Turma de ${schoolYear}`,
        status: closed ? ClassGroupStatus.CLOSED : ClassGroupStatus.ACTIVE,
        createdAt: new Date(Date.UTC(schoolYear, 0, 2)),
        closedAt: closed ? new Date(Date.UTC(schoolYear, 11, 15)) : null,
      },
      new UniqueEntityId(),
    );
    await groups.create(group);
    return group;
  }

  return { coordinatorId: actor.id.toString(), users, groups, staff, now, seed };
}

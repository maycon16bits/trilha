import { Subject } from "../domain/academic/entities/subject.entity";
import { User } from "../domain/identity/entities/user.entity";
import { UserRole } from "../domain/identity/enums";
import { InMemorySubjectRepository } from "./repositories/in-memory-subject.repository";
import { InMemoryUserRepository } from "./repositories/in-memory-user.repository";

export const unauthorizedSubjectActors = [
  [UserRole.STUDENT, false],
  [UserRole.TEACHER, false],
  [UserRole.COORDINATOR, true],
] as const;

export async function subjectFixture(role = UserRole.COORDINATOR, inactive = false) {
  const users = new InMemoryUserRepository();
  const subjects = new InMemorySubjectRepository();
  const now = new Date();
  const actor = User.create(
    { name: "Test User", email: "user@example.com", phone: "81999999999", passwordHash: "unused", role },
    now,
  );
  if (inactive) actor.deactivate(now);
  await users.add(actor);

  async function seed(name = "Matemática", allowsEssay = false) {
    const subject = Subject.create({ name, allowsEssay }, now);
    await subjects.create(subject);
    return subject;
  }

  return { users, subjects, seed, coordinatorId: actor.id.toString() };
}

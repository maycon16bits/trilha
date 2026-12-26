import { randomUUID } from "node:crypto";
import { ClassSubject } from "../domain/academic/entities/class-subject.entity";
import { Subject } from "../domain/academic/entities/subject.entity";
import type { ClassSubjectTransaction } from "../domain/academic/repositories/class-subject-transaction";
import { StaffProfile, User } from "../domain/identity/entities";
import { UserRole } from "../domain/identity/enums";
import { UniqueEntityId } from "../domain/shared/unique-entity-id";
import { classGroupFixture } from "./class-group-fixture";
import { InMemoryClassSubjectRepository } from "./repositories/in-memory-class-subject.repository";
import { InMemorySubjectRepository } from "./repositories/in-memory-subject.repository";

interface AccountOptions {
  role?: UserRole;
  active?: boolean;
  withProfile?: boolean;
}

export async function classSubjectFixture(role = UserRole.COORDINATOR, inactive = false) {
  const f = await classGroupFixture(role, inactive);
  const { staff, users, groups, now } = f;
  const subjects = new InMemorySubjectRepository();
  const links = new InMemoryClassSubjectRepository(subjects, users);
  const transaction: ClassSubjectTransaction = {
    run: (_, work) => work({ groups, users, staff, links, subjects }),
  };

  async function account(name: string, options: AccountOptions = {}) {
    const { role = UserRole.TEACHER, active = true, withProfile = role !== UserRole.STUDENT } = options;
    const user = User.create(
      { name, role, email: randomUUID() + "@example.com", phone: "81999999999", passwordHash: "unused" },
      now,
    );
    if (!active) user.deactivate(now);
    await users.add(user);
    if (withProfile) await staff.add(StaffProfile.create({ userId: user.id }, now));
    return user;
  }

  async function subject(name = "Física", allowsEssay = false, isActive = true) {
    const item = Subject.restore({ name, allowsEssay, isActive, createdAt: now }, new UniqueEntityId());
    await subjects.create(item);
    return item;
  }

  async function setupGroup(closed = false) {
    const group = await f.seed(2027, closed);
    const course = await subject();
    const teacher = await account("Ana Silva");
    const input = {
      coordinatorId: f.coordinatorId,
      classGroupId: group.id.toString(),
      subjectId: course.id.toString(),
      teacherId: teacher.id.toString(),
    };

    async function assign() {
      const link = ClassSubject.create({ classGroupId: group.id, subjectId: course.id, teacherId: teacher.id });
      await links.create(link);
      return link;
    }

    return { group, course, teacher, input, assign };
  }

  return { ...f, subjects, links, transaction, account, subject, setupGroup };
}

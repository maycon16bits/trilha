import { UserRole, UserStatus } from "../domain/identity/enums";
import { PrismaClassSubjectRepository } from "../infrastructure/database/repositories/academic/prisma-class-subject.repository";
import { PrismaClassSubjectTransaction } from "../infrastructure/database/repositories/academic/prisma-class-subject-transaction";
import { classGroupDatabaseFixture } from "./class-group-database-fixture";

export function classSubjectDatabaseFixture(f = classGroupDatabaseFixture()) {
  const { prisma } = f;
  const links = new PrismaClassSubjectRepository(prisma);
  const transaction = new PrismaClassSubjectTransaction(prisma);

  async function teacher(name = "Ana Silva", status = UserStatus.ACTIVE, withProfile = true) {
    const user = await f.actor(UserRole.TEACHER, status);
    if (!withProfile) await prisma.staffProfile.delete({ where: { userId: user.id } });
    return prisma.user.update({ where: { id: user.id }, data: { name } });
  }

  async function setupGroup(closed = false) {
    const coordinator = await f.actor();
    const group = await f.seed(2027, closed);
    const course = await prisma.subject.create({ data: { name: "Física" } });
    const responsible = await teacher();
    const data = { classGroupId: group.id, subjectId: course.id, teacherId: responsible.id };
    const input = { coordinatorId: coordinator.id, ...data };
    return { input, data, group, course, responsible, assign: () => prisma.classSubject.create({ data }) };
  }

  async function linkedContent(classSubjectId: string, uploadedBy: string) {
    const list = await prisma.questionList.create({ data: { classSubjectId, title: "Lista 1" } });
    const material = await prisma.material.create({
      data: {
        classSubjectId,
        uploadedBy,
        title: "Material 1",
        fileKey: "classes/example.pdf",
        mime: "application/pdf",
        sizeBytes: 1024n,
      },
    });
    return { list, material };
  }

  return { ...f, links, transaction, teacher, setupGroup, linkedContent };
}

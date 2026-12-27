import { randomUUID } from "node:crypto";
import { SchoolSituation, UserRole, UserStatus } from "../domain/identity/enums";
import { createPrismaClient } from "../infrastructure/database/prisma";
import { PrismaClassGroupRepository } from "../infrastructure/database/repositories/academic/prisma-class-group.repository";
import { PrismaUserRepository } from "../infrastructure/database/repositories/prisma-user.repository";

export function classGroupDatabaseFixture() {
  if (!process.env.TEST_DATABASE_URL) throw new Error("TEST_DATABASE_URL não foi configurada");
  const prisma = createPrismaClient(process.env.TEST_DATABASE_URL);
  const groups = new PrismaClassGroupRepository(prisma);
  const users = new PrismaUserRepository(prisma);

  afterAll(async () => {
    await prisma.$disconnect();
  });

  function actor(role = UserRole.COORDINATOR, status = UserStatus.ACTIVE) {
    return prisma.user.create({
      data: {
        name: "Test User",
        email: randomUUID() + "@example.com",
        phone: "81999999999",
        passwordHash: "unused",
        role,
        status,
        ...(role !== UserRole.STUDENT && { staffProfile: { create: {} } }),
      },
    });
  }

  function seed(schoolYear: number, closed = false) {
    return prisma.classGroup.create({
      data: {
        name: `Pré Universitário - Turma de ${schoolYear}`,
        schoolYear,
        createdAt: new Date(Date.UTC(schoolYear, 0, 2)),
        status: closed ? "CLOSED" : "ACTIVE",
        closedAt: closed ? new Date(Date.UTC(schoolYear, 11, 15)) : null,
      },
    });
  }

  async function assign(classGroupId: string, ...names: string[]) {
    const teacher = await actor(UserRole.TEACHER);
    for (const name of names) {
      const subject = await prisma.subject.upsert({ where: { name }, create: { name }, update: {} });
      await prisma.classSubject.create({ data: { classGroupId, teacherId: teacher.id, subjectId: subject.id } });
    }
  }

  async function enroll(classGroupId: string, status: "ACTIVE" | "WITHDRAWN" = "ACTIVE") {
    const student = await actor(UserRole.STUDENT);
    await prisma.student.create({
      data: {
        userId: student.id,
        birthDate: new Date("2006-06-01T00:00:00Z"),
        educationLevel: "HIGH_SCHOOL_COMPLETED",
        schoolName: "Escola de teste",
        schoolSituation: SchoolSituation.FINISHED,
        approvalStatus: "APPROVED",
        emergencyContact: {
          create: { name: "Contato de teste", relationship: "Mãe", phone: "81988888888", isGuardian: true },
        },
        enrollments: { create: { classGroupId, status } },
      },
    });
  }

  return { prisma, groups, users, actor, seed, assign, enroll };
}

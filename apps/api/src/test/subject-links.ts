import { randomUUID } from "node:crypto";
import type { PrismaClient } from "../generated/prisma/client";

export const subjectLinks = ["active class", "closed class", "topic", "question"] as const;

export async function linkSubject(prisma: PrismaClient, subjectId: string, link: (typeof subjectLinks)[number]) {
  if (link === "topic") {
    await prisma.topic.create({ data: { subjectId, name: "Funções" } });
    return;
  }

  const teacher = await prisma.user.create({
    data: {
      name: "Test Teacher",
      email: randomUUID() + "@example.com",
      phone: "81999999999",
      passwordHash: "unused",
      role: "TEACHER",
      staffProfile: { create: {} },
    },
  });

  if (link === "question") {
    const topic = await prisma.topic.create({ data: { subjectId, name: "Geometria" } });
    await prisma.question.create({
      data: { subjectId, topicId: topic.id, createdBy: teacher.id, source: "AUTHORED", isArchived: true },
    });
    return;
  }

  const closed = link === "closed class";
  await prisma.classGroup.create({
    data: {
      name: closed ? "Turma 2025" : "Turma 2026",
      schoolYear: closed ? 2025 : 2026,
      status: closed ? "CLOSED" : "ACTIVE",
      closedAt: closed ? new Date("2025-12-20T21:00:00Z") : null,
      classSubjects: { create: { subjectId, teacherId: teacher.id } },
    },
  });
}

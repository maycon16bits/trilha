import { Subject } from "../../../../domain/academic/entities/subject.entity";
import { UniqueEntityId } from "../../../../domain/shared/unique-entity-id";
import { linkSubject, subjectLinks } from "../../../../test/subject-links";
import { createPrismaClient } from "../../prisma";
import { PrismaSubjectRepository } from "./prisma-subject.repository";

describe("PrismaSubjectRepository", () => {
  if (!process.env.TEST_DATABASE_URL) throw new Error("TEST_DATABASE_URL não foi configurada");
  const prisma = createPrismaClient(process.env.TEST_DATABASE_URL);
  const subjects = new PrismaSubjectRepository(prisma);

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("round trips a subject, updates only supplied fields and deletes it when unused", async () => {
    const subject = Subject.create({ name: "Redação", allowsEssay: true }, new Date());
    expect(await subjects.findById(subject.id)).toBeNull();
    await subjects.create(subject);
    const stored = await subjects.findByName(" REDACAO ");
    expect(stored?.id).toEqual(subject.id);
    expect(stored?.createdAt).toEqual(subject.createdAt);
    expect(stored?.name).toBe("Redação");
    expect(await subjects.hasLinks(subject.id)).toBe(false);
    const updated = await subjects.update(subject.id, { name: "Escrita" });
    expect(updated.allowsEssay).toBe(true);
    expect(await subjects.findByName("Redação")).toBeNull();
    expect((await subjects.findById(subject.id))?.name).toBe("Escrita");
    await subjects.delete(subject.id);
    expect(await subjects.findAll()).toEqual([]);
  });

  it("enforces normalized uniqueness even without a prior lookup", async () => {
    const math = Subject.create({ name: "Matemática" }, new Date());
    const other = Subject.create({ name: "Física" }, new Date());
    await subjects.create(math);
    await subjects.create(other);
    const conflict = { code: "SUBJECT_ALREADY_EXISTS" };
    const duplicate = Subject.create({ name: "MATEMATICA" }, new Date());
    await expect(subjects.create(duplicate)).rejects.toMatchObject(conflict);
    await expect(subjects.update(other.id, { name: "matematica" })).rejects.toMatchObject(conflict);
    expect((await subjects.findById(other.id))?.name).toBe("Física");
  });

  it("counts both years, topics and archived questions", async () => {
    const subject = Subject.create({ name: "Matemática" }, new Date());
    await subjects.create(subject);
    for (const link of subjectLinks) await linkSubject(prisma, subject.id.toString(), link);
    const [item] = await subjects.findAll();
    expect(item?.subject.id).toEqual(subject.id);
    expect(item?.usage).toEqual({ classGroupsCount: 2, topicsCount: 2, questionsCount: 1 });
  });

  it.each(subjectLinks)("maps a new %s link after the pre-check to a conflict", async (link) => {
    const subject = Subject.create({ name: "Matemática" }, new Date());
    await subjects.create(subject);
    expect(await subjects.hasLinks(subject.id)).toBe(false);
    await linkSubject(prisma, subject.id.toString(), link);
    await expect(subjects.delete(subject.id)).rejects.toMatchObject({ code: "SUBJECT_IN_USE" });
    expect(await subjects.hasLinks(subject.id)).toBe(true);
    expect(await subjects.findById(subject.id)).not.toBeNull();
  });

  it("reports missing records during update and delete", async () => {
    const id = new UniqueEntityId();
    const missing = { code: "SUBJECT_NOT_FOUND" };
    await expect(subjects.update(id, { name: "Biologia" })).rejects.toMatchObject(missing);
    await expect(subjects.delete(id)).rejects.toMatchObject(missing);
  });
});

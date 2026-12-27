import { randomUUID } from "node:crypto";
import { createSubjectsTestApp } from "../../../test/create-subjects-test-app";
import { linkSubject } from "../../../test/subject-links";

describe("PATCH /subjects/:subjectId (Prisma)", () => {
  const f = createSubjectsTestApp();

  it("preserves all links and fields omitted by a partial update", async () => {
    const subject = await f.seed("Matemática", true);
    const subjectId = subject.id;
    await linkSubject(f.prisma, subjectId, "active class");
    await linkSubject(f.prisma, subjectId, "closed class");
    await linkSubject(f.prisma, subjectId, "question");
    const links = () =>
      f.prisma.subject.findUniqueOrThrow({
        where: { id: subjectId },
        select: {
          createdAt: true,
          classSubjects: { orderBy: { id: "asc" } },
          questions: true,
          topics: true,
        },
      });
    const before = await links();
    const { body } = await f.patch(subjectId).send({ name: "  Matemática Geral " }).expect(200);
    expect(body).toEqual({ subjectId, name: "Matemática Geral", allowsEssay: true, isActive: true });
    await f.patch(subjectId).send({ allowsEssay: false }).expect(200);
    expect(await links()).toEqual(before);
    expect(await f.prisma.subject.findUnique({ where: { id: subjectId } })).toMatchObject({
      name: "Matemática Geral",
      allowsEssay: false,
    });
  });

  it("accepts its own normalized name but refuses another subject's name", async () => {
    const subject = await f.seed();
    await f.seed("Física");
    await f.patch(subject.id).send({ name: "MATEMÁTICA" }).expect(200);
    const { body } = await f.patch(subject.id).send({ name: "fisica", allowsEssay: true }).expect(409);
    expect(body.error.code).toBe("SUBJECT_ALREADY_EXISTS");
    expect(await f.prisma.subject.findUnique({ where: { id: subject.id } })).toMatchObject({
      name: "MATEMÁTICA",
      allowsEssay: false,
    });
  });

  it.each([{}, { name: " " }, { name: null }, { allowsEssay: null }, { allowsEssay: 1 }, { isActive: false }])(
    "rejects invalid changes %j",
    async (changes) => {
      const subject = await f.seed();
      await f.patch(subject.id).send(changes).expect(400);
      expect(await f.prisma.subject.findUnique({ where: { id: subject.id } })).toEqual(subject);
    },
  );

  it("distinguishes invalid IDs from missing subjects", async () => {
    await f.patch("invalid").send({ name: "Biologia" }).expect(400);
    const { body } = await f.patch(randomUUID()).send({ name: "Biologia" }).expect(404);
    expect(body.error.code).toBe("SUBJECT_NOT_FOUND");
  });
});

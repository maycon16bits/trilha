import { randomUUID } from "node:crypto";
import { createSubjectsTestApp } from "../../../test/create-subjects-test-app";
import { linkSubject } from "../../../test/subject-links";
import { expectResponse, type ApiError } from "../../../test/make-request";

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
    const { body } = await expectResponse({ ...f.patch(subjectId), body: { name: "  Matemática Geral " } }, 200);
    expect(body).toEqual({ subjectId, name: "Matemática Geral", allowsEssay: true, isActive: true });
    await expectResponse({ ...f.patch(subjectId), body: { allowsEssay: false } }, 200);
    expect(await links()).toEqual(before);
    expect(await f.prisma.subject.findUnique({ where: { id: subjectId } })).toMatchObject({
      name: "Matemática Geral",
      allowsEssay: false,
    });
  });

  it("accepts its own normalized name but refuses another subject's name", async () => {
    const subject = await f.seed();
    await f.seed("Física");
    await expectResponse({ ...f.patch(subject.id), body: { name: "MATEMÁTICA" } }, 200);
    const { body } = await expectResponse<ApiError>(
      { ...f.patch(subject.id), body: { name: "fisica", allowsEssay: true } },
      409,
    );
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
      await expectResponse({ ...f.patch(subject.id), body: changes }, 400);
      expect(await f.prisma.subject.findUnique({ where: { id: subject.id } })).toEqual(subject);
    },
  );

  it("distinguishes invalid IDs from missing subjects", async () => {
    await expectResponse({ ...f.patch("invalid"), body: { name: "Biologia" } }, 400);
    const { body } = await expectResponse<ApiError>({ ...f.patch(randomUUID()), body: { name: "Biologia" } }, 404);
    expect(body.error.code).toBe("SUBJECT_NOT_FOUND");
  });
});

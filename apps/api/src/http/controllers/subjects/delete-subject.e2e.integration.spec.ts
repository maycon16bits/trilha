import { randomUUID } from "node:crypto";
import { createSubjectsTestApp } from "../../../test/create-subjects-test-app";
import { linkSubject, subjectLinks } from "../../../test/subject-links";

describe("DELETE /subjects/:subjectId (Prisma)", () => {
  const f = createSubjectsTestApp();

  it("physically removes unused subjects and releases the name", async () => {
    const subject = await f.seed();
    await f.delete(subject.id).expect(204, "");
    expect(await f.prisma.subject.findUnique({ where: { id: subject.id } })).toBeNull();
    await f.post().send({ name: "matematica" }).expect(201);
  });

  it.each(subjectLinks)("refuses deletion after a new %s link even if the catalog allowed it", async (link) => {
    const subject = await f.seed();
    expect((await f.get().expect(200)).body.items[0].canDelete).toBe(true);
    await linkSubject(f.prisma, subject.id, link);
    const { body } = await f.delete(subject.id).expect(409);
    expect(body.error.code).toBe("SUBJECT_IN_USE");
    expect(await f.prisma.subject.findUnique({ where: { id: subject.id } })).toEqual(subject);
    expect((await f.get().expect(200)).body.items[0].canDelete).toBe(false);
  });

  it("distinguishes invalid IDs from missing subjects", async () => {
    await f.delete("invalid").expect(400);
    const { body } = await f.delete(randomUUID()).expect(404);
    expect(body.error.code).toBe("SUBJECT_NOT_FOUND");
  });
});

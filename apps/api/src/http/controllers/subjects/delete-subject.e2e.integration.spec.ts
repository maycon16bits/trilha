import { randomUUID } from "node:crypto";
import { createSubjectsTestApp } from "../../../test/create-subjects-test-app";
import { linkSubject, subjectLinks } from "../../../test/subject-links";
import { expectResponse, type ApiError } from "../../../test/make-request";

describe("DELETE /subjects/:subjectId (Prisma)", () => {
  const f = createSubjectsTestApp();

  it("physically removes unused subjects and releases the name", async () => {
    const subject = await f.seed();
    await expectResponse(f.delete(subject.id), 204, { body: "" });
    expect(await f.prisma.subject.findUnique({ where: { id: subject.id } })).toBeNull();
    await expectResponse({ ...f.post(), body: { name: "matematica" } }, 201);
  });

  it.each(subjectLinks)("refuses deletion after a new %s link even if the catalog allowed it", async (link) => {
    const subject = await f.seed();
    expect((await expectResponse<{ items: { canDelete: boolean }[] }>(f.get(), 200)).body.items[0]?.canDelete).toBe(
      true,
    );
    await linkSubject(f.prisma, subject.id, link);
    const { body } = await expectResponse<ApiError>(f.delete(subject.id), 409);
    expect(body.error.code).toBe("SUBJECT_IN_USE");
    expect(await f.prisma.subject.findUnique({ where: { id: subject.id } })).toEqual(subject);
    expect((await expectResponse<{ items: { canDelete: boolean }[] }>(f.get(), 200)).body.items[0]?.canDelete).toBe(
      false,
    );
  });

  it("distinguishes invalid IDs from missing subjects", async () => {
    await expectResponse(f.delete("invalid"), 400);
    const { body } = await expectResponse<ApiError>(f.delete(randomUUID()), 404);
    expect(body.error.code).toBe("SUBJECT_NOT_FOUND");
  });
});

import { createSubjectsTestApp } from "../../../test/create-subjects-test-app";
import { linkSubject } from "../../../test/subject-links";
import { expectResponse } from "../../../test/make-request";

describe("GET /subjects (Prisma)", () => {
  const f = createSubjectsTestApp();

  it("returns an empty catalog and rejects repeated search parameters", async () => {
    await expectResponse(f.get(), 200, { body: { items: [] } });
    await expectResponse({ ...f.get(), query: { search: ["a", "b"] } }, 400);
  });

  it("returns the catalog in alphabetical order with usage across school years", async () => {
    const writing = await f.seed("Redação", true);
    const math = await f.seed();
    const physics = await f.seed("Física");
    await linkSubject(f.prisma, math.id, "active class");
    await linkSubject(f.prisma, math.id, "closed class");
    await linkSubject(f.prisma, physics.id, "topic");
    const { body } = await expectResponse<{ items: unknown[] }>(f.get(), 200, {
      headers: { "Cache-Control": "no-store" },
    });
    expect(body.items).toEqual([
      expect.objectContaining({ subjectId: physics.id, name: "Física", classGroupsCount: 0, canDelete: false }),
      expect.objectContaining({ subjectId: math.id, name: "Matemática", classGroupsCount: 2, canDelete: false }),
      {
        subjectId: writing.id,
        name: "Redação",
        allowsEssay: true,
        isActive: true,
        classGroupsCount: 0,
        canDelete: true,
      },
    ]);
    const filtered = await expectResponse<{ items: unknown[] }>({ ...f.get(), query: { search: " DACAO " } }, 200);
    expect(filtered.body.items).toEqual([body.items[2]]);
  });
});

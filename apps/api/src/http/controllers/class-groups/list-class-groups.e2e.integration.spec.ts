import { createClassGroupsTestApp } from "../../../test/create-class-groups-test-app";
import { expectResponse, type ApiError } from "../../../test/make-request";

describe("GET /class-groups (Prisma)", () => {
  const f = createClassGroupsTestApp();

  it("returns an empty list and rejects repeated search values", async () => {
    const api = await f.coordinator();
    await expectResponse(api.list(), 200, { body: { items: [] } });
    const { body } = await expectResponse<ApiError>({ ...api.list(), query: { search: ["2026", "2027"] } }, 400);
    expect(body.error.code).toBe("BAD_REQUEST");
  });

  it("lists years in descending order and filters by year or subject without exposing people", async () => {
    const api = await f.coordinator();
    const past = await f.seed(2025, true);
    const next = await f.seed(2027);
    await f.assign(past.id, "Português", "Português Instrumental");
    await f.enroll(past.id);
    await f.enroll(past.id, "WITHDRAWN");
    const { body } = await expectResponse<{ items: unknown[] }>(api.list(), 200, {
      headers: { "Cache-Control": "no-store" },
    });
    expect(body.items).toEqual([
      expect.objectContaining({ classGroupId: next.id, status: "ACTIVE", subjectsCount: 0, studentsCount: 0 }),
      {
        classGroupId: past.id,
        name: past.name,
        schoolYear: 2025,
        status: "CLOSED",
        closedAt: past.closedAt?.toISOString(),
        isCurrentYear: expect.any(Boolean),
        subjectsCount: 2,
        studentsCount: 1,
      },
    ]);
    for (const search of ["2025", " PORTUGUES "]) {
      await expectResponse({ ...api.list(), query: { search } }, 200, { body: { items: [body.items[1]] } });
    }
    await expectResponse({ ...api.list(), query: { search: "   " } }, 200, { body });
    await expectResponse({ ...api.list(), query: { search: "Matemática" } }, 200, { body: { items: [] } });
  });
});

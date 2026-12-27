import { randomUUID } from "node:crypto";
import { createClassGroupsTestApp } from "../../../test/create-class-groups-test-app";
import { expectResponse, type ApiError } from "../../../test/make-request";

describe("GET /class-groups/:classGroupId (Prisma)", () => {
  const f = createClassGroupsTestApp();

  it("returns the same closed group on repeat reads with dates and counts", async () => {
    const api = await f.coordinator();
    const group = await f.seed(2025, true);
    await f.assign(group.id, "Física");
    await f.enroll(group.id);
    const { body } = await expectResponse(api.view(group.id), 200, { headers: { "Cache-Control": "no-store" } });
    expect(body).toEqual({
      classGroupId: group.id,
      name: group.name,
      schoolYear: 2025,
      status: "CLOSED",
      createdAt: group.createdAt.toISOString(),
      closedAt: group.closedAt?.toISOString(),
      subjectsCount: 1,
      studentsCount: 1,
      isCurrentYear: expect.any(Boolean),
    });
    await expectResponse(api.view(group.id), 200, { body });
    expect(await f.prisma.classGroup.findUnique({ where: { id: group.id } })).toEqual(group);
  });

  it("distinguishes an invalid UUID from a missing group", async () => {
    const api = await f.coordinator();
    const invalid = await expectResponse<ApiError>(api.view("invalid"), 400);
    expect(invalid.body.error.code).toBe("BAD_REQUEST");
    const missing = await expectResponse<ApiError>(api.view(randomUUID()), 404);
    expect(missing.body.error.code).toBe("CLASS_GROUP_NOT_FOUND");
  });
});

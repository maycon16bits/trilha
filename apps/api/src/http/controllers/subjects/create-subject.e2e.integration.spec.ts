import { UserRole, UserStatus } from "../../../domain/identity/enums";
import { createSubjectsTestApp } from "../../../test/create-subjects-test-app";
import { bearerHeaders, expectResponse, makeRequest } from "../../../test/make-request";

describe("POST /subjects (Prisma)", () => {
  const f = createSubjectsTestApp();

  it("creates active subjects with optional essay permission", async () => {
    const { body } = await expectResponse<{ subjectId: string }>(
      { ...f.post(), body: { name: "  Matemática " } },
      201,
      { headers: { "Cache-Control": "no-store" } },
    );
    expect(body).toEqual({ subjectId: expect.any(String), name: "Matemática", allowsEssay: false, isActive: true });
    const result = await expectResponse<{ subjectId: string }>(
      { ...f.post(), body: { name: "Redação", allowsEssay: true } },
      201,
    );
    const saved = await f.prisma.subject.findUnique({ where: { id: result.body.subjectId } });
    expect(saved).toMatchObject({ name: "Redação", allowsEssay: true, isActive: true });
  });

  it.each([
    {},
    { name: " " },
    { name: "x".repeat(101) },
    { name: 99 },
    { name: "Física", allowsEssay: "false" },
    { name: "Física", allowsEssay: null },
    { name: "Física", coordinatorId: "other" },
    { name: "Física", isActive: false },
  ])("rejects invalid or extra fields %j", async (body) => {
    await expectResponse({ ...f.post(), body }, 400);
    expect(await f.prisma.subject.count()).toBe(0);
  });

  it("returns a conflict for equivalent names even on concurrent requests", async () => {
    const results = await Promise.all([
      makeRequest({ ...f.post(), body: { name: "Física" } }),
      makeRequest({ ...f.post(), body: { name: " FISICA " } }),
    ]);
    expect(results.map((result) => result.status).sort()).toEqual([201, 409]);
    expect(results.find((result) => result.status === 409)?.body).toMatchObject({
      error: { code: "SUBJECT_ALREADY_EXISTS" },
    });
    expect(await f.prisma.subject.count()).toBe(1);
  });

  it("requires an active coordinator on all catalog routes", async () => {
    const subject = await f.seed();
    const path = "/subjects/" + subject.id;
    const student = await f.actor(UserRole.STUDENT);
    const teacher = await f.actor(UserRole.TEACHER);
    const inactive = await f.actor(UserRole.COORDINATOR, UserStatus.INACTIVE);
    const routes = [
      () => ({ method: "post", path: "/subjects", body: { name: "Física" } }) as const,
      () => ({ method: "get", path: "/subjects" }) as const,
      () => ({ method: "patch", path, body: { allowsEssay: true } }) as const,
      () => ({ method: "delete", path }) as const,
    ];

    for (const route of routes) {
      await expectResponse(route(), 401);
      await expectResponse({ ...route(), headers: bearerHeaders("invalid") }, 401);
      await expectResponse({ ...route(), headers: bearerHeaders(student) }, 403);
      await expectResponse({ ...route(), headers: bearerHeaders(teacher) }, 403);
      await expectResponse({ ...route(), headers: bearerHeaders(inactive) }, 401);
    }
    expect(await f.prisma.subject.findMany()).toEqual([subject]);
  });
});

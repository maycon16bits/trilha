import { UserRole, UserStatus } from "../../../domain/identity/enums";
import { createClassSubjectsTestApp } from "../../../test/create-class-subjects-test-app";
import { bearerHeaders, expectResponse } from "../../../test/make-request";

describe("GET /teachers/active (Prisma)", () => {
  const f = createClassSubjectsTestApp();

  it("lists only eligible teachers without contacts or credentials", async () => {
    const api = await f.gradeApi();
    await expectResponse(api.teachers(), 200, { body: { items: [] } });
    const { responsible, assign } = await f.setupGroup();
    await assign();
    await f.actor(UserRole.STUDENT);
    await f.teacher("Sem perfil", UserStatus.ACTIVE, false);
    await f.teacher("Inativo", UserStatus.INACTIVE);
    const other = await f.teacher("Bruna");
    await expectResponse(api.teachers(), 200, {
      body: {
        items: [
          { teacherId: responsible.id, name: responsible.name },
          { teacherId: other.id, name: other.name },
        ],
      },
      headers: { "Cache-Control": "no-store" },
    });
  });

  it("requires an authenticated active coordinator for all four operations", async () => {
    const { data, assign } = await f.setupGroup();
    const link = await assign();
    const teacher = await f.tokenFor(UserRole.TEACHER);
    const student = await f.tokenFor(UserRole.STUDENT);
    const inactive = await f.tokenFor(UserRole.COORDINATOR, UserStatus.INACTIVE);
    const path = f.path(data.classGroupId);
    const routes = [
      () => ({ method: "get", path: "/teachers/active" }) as const,
      () => ({ method: "get", path }) as const,
      () => ({ method: "post", path, body: { teacherId: data.teacherId, subjectId: data.subjectId } }) as const,
      () => ({ method: "patch", path: path + "/" + link.id, body: { teacherId: data.teacherId } }) as const,
    ];
    for (const route of routes) {
      await expectResponse(route(), 401);
      await expectResponse({ ...route(), headers: bearerHeaders("invalid") }, 401);
      await expectResponse({ ...route(), headers: bearerHeaders(teacher) }, 403);
      await expectResponse({ ...route(), headers: bearerHeaders(student) }, 403);
      await expectResponse({ ...route(), headers: bearerHeaders(inactive) }, 401);
    }
    expect(await f.prisma.classSubject.findMany()).toEqual([link]);
  });
});

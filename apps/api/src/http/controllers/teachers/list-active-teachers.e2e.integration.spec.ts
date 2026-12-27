import request from "supertest";
import { UserRole, UserStatus } from "../../../domain/identity/enums";
import { createClassSubjectsTestApp } from "../../../test/create-class-subjects-test-app";

describe("GET /teachers/active (Prisma)", () => {
  const f = createClassSubjectsTestApp();

  it("lists only eligible teachers without contacts or credentials", async () => {
    const api = await f.gradeApi();
    await api.teachers().expect(200, { items: [] });
    const { responsible, assign } = await f.setupGroup();
    await assign();
    await f.actor(UserRole.STUDENT);
    await f.teacher("Sem perfil", UserStatus.ACTIVE, false);
    await f.teacher("Inativo", UserStatus.INACTIVE);
    const other = await f.teacher("Bruna");
    await api.teachers().expect("Cache-Control", "no-store").expect(200, {
      items: [
        { teacherId: responsible.id, name: responsible.name },
        { teacherId: other.id, name: other.name },
      ],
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
      () => request(f.app).get("/teachers/active"),
      () => request(f.app).get(path),
      () => request(f.app).post(path).send({ teacherId: data.teacherId, subjectId: data.subjectId }),
      () => request(f.app).patch(path + "/" + link.id).send({ teacherId: data.teacherId }),
    ];
    for (const route of routes) {
      await route().expect(401);
      await route().auth("invalid", { type: "bearer" }).expect(401);
      await route().auth(teacher, { type: "bearer" }).expect(403);
      await route().auth(student, { type: "bearer" }).expect(403);
      await route().auth(inactive, { type: "bearer" }).expect(401);
    }
    expect(await f.prisma.classSubject.findMany()).toEqual([link]);
  });
});

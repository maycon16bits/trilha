import request from "supertest";
import { UserRole, UserStatus } from "../../../domain/identity/enums";
import { createClassGroupsTestApp } from "../../../test/create-class-groups-test-app";

describe("POST /class-groups (Prisma)", () => {
  const f = createClassGroupsTestApp();

  it.each([1000, 2027, 9999])("accepts year %i, returns a usable ID and rejects a retry", async (schoolYear) => {
    const api = await f.coordinator();
    const { body } = await api.create().send({ schoolYear }).expect(201).expect("Cache-Control", "no-store");
    expect(body).toEqual({
      classGroupId: expect.any(String),
      name: `Pré Universitário - Turma de ${schoolYear}`,
      schoolYear,
      status: "ACTIVE",
      closedAt: null,
      createdAt: expect.any(String),
    });
    const details = await api.view(body.classGroupId).expect(200);
    expect(details.body).toEqual({ ...body, subjectsCount: 0, studentsCount: 0, isCurrentYear: expect.any(Boolean) });
    const retry = await api.create().send({ schoolYear }).expect(409);
    expect(retry.body.error.code).toBe("CLASS_GROUP_ALREADY_EXISTS");
    expect(await f.prisma.classGroup.count()).toBe(1);
  });

  it("rejects a missing body and a JSON array instead of a single object", async () => {
    const api = await f.coordinator();
    await api.create().expect(400);
    await api.create().send([{ schoolYear: 2027 }]).expect(400);
    expect(await f.prisma.classGroup.count()).toBe(0);
  });

  it.each([
    {},
    { schoolYear: null },
    { schoolYear: "" },
    { schoolYear: "2027" },
    { schoolYear: true },
    { schoolYear: 2026.5 },
    { schoolYear: 999 },
    { schoolYear: 10000 },
    { schoolYear: 2027, name: "Outra turma" },
    { schoolYear: 2027, shift: "NIGHT" },
    { schoolYear: 2027, status: "CLOSED" },
    { schoolYear: 2027, closedAt: null },
    { schoolYear: 2027, coordinatorId: "other" },
  ])("rejects invalid input %j without persisting a group", async (payload) => {
    const api = await f.coordinator();
    const { body } = await api.create().send(payload).expect(400);
    expect(body.error.code).toBe("VALIDATION_ERROR");
    expect(await f.prisma.classGroup.count()).toBe(0);
  });

  it("rejects a year reserved by a closed group", async () => {
    const api = await f.coordinator();
    const original = await f.seed(2025, true);
    const { body } = await api.create().send({ schoolYear: 2025 }).expect(409);
    expect(body.error.code).toBe("CLASS_GROUP_ALREADY_EXISTS");
    expect(await f.prisma.classGroup.findMany()).toEqual([original]);
  });

  it("returns one 201 and one 409 for concurrent registrations", async () => {
    const api = await f.coordinator();
    const create = () => api.create().send({ schoolYear: 2028 });
    const results = await Promise.all([create(), create()]);
    expect(results.map((result) => result.status).sort()).toEqual([201, 409]);
    expect(results.find((result) => result.status === 409)?.body.error.code).toBe("CLASS_GROUP_ALREADY_EXISTS");
    expect(await f.prisma.classGroup.count({ where: { schoolYear: 2028 } })).toBe(1);
  });

  it("protects all routes and rechecks the active account even with a valid token", async () => {
    const group = await f.seed(2026);
    const teacher = await f.tokenFor(UserRole.TEACHER);
    const student = await f.tokenFor(UserRole.STUDENT);
    const inactive = await f.tokenFor(UserRole.COORDINATOR, UserStatus.INACTIVE);
    const routes = [
      () => request(f.app).post("/class-groups").send({ schoolYear: 2027 }),
      () => request(f.app).get("/class-groups"),
      () => request(f.app).get("/class-groups/" + group.id),
    ];
    for (const route of routes) {
      await route().expect(401);
      await route().auth("invalid", { type: "bearer" }).expect(401);
      await route().auth(inactive, { type: "bearer" }).expect(401);
      await route().auth(teacher, { type: "bearer" }).expect(403);
      await route().auth(student, { type: "bearer" }).expect(403);
    }
    expect(await f.prisma.classGroup.findMany()).toEqual([group]);
  });
});

import request from "supertest";
import { UserRole, UserStatus } from "../../../domain/identity/enums";
import { createSubjectsTestApp } from "../../../test/create-subjects-test-app";

describe("POST /subjects (Prisma)", () => {
  const f = createSubjectsTestApp();

  it("creates active subjects with optional essay permission", async () => {
    const { body } = await f.post().send({ name: "  Matemática " }).expect(201).expect("Cache-Control", "no-store");
    expect(body).toEqual({ subjectId: expect.any(String), name: "Matemática", allowsEssay: false, isActive: true });
    const result = await f.post().send({ name: "Redação", allowsEssay: true }).expect(201);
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
    await f.post().send(body).expect(400);
    expect(await f.prisma.subject.count()).toBe(0);
  });

  it("returns a conflict for equivalent names even on concurrent requests", async () => {
    const results = await Promise.all([f.post().send({ name: "Física" }), f.post().send({ name: " FISICA " })]);
    expect(results.map((result) => result.status).sort()).toEqual([201, 409]);
    expect(results.find((result) => result.status === 409)?.body.error.code).toBe("SUBJECT_ALREADY_EXISTS");
    expect(await f.prisma.subject.count()).toBe(1);
  });

  it("requires an active coordinator on all catalog routes", async () => {
    const subject = await f.seed();
    const path = "/subjects/" + subject.id;
    const student = await f.actor(UserRole.STUDENT);
    const teacher = await f.actor(UserRole.TEACHER);
    const inactive = await f.actor(UserRole.COORDINATOR, UserStatus.INACTIVE);
    const routes = [
      () => request(f.app).post("/subjects").send({ name: "Física" }),
      () => request(f.app).get("/subjects"),
      () => request(f.app).patch(path).send({ allowsEssay: true }),
      () => request(f.app).delete(path),
    ];

    for (const route of routes) {
      await route().expect(401);
      await route().auth("invalid", { type: "bearer" }).expect(401);
      await route().auth(student, { type: "bearer" }).expect(403);
      await route().auth(teacher, { type: "bearer" }).expect(403);
      await route().auth(inactive, { type: "bearer" }).expect(401);
    }
    expect(await f.prisma.subject.findMany()).toEqual([subject]);
  });
});

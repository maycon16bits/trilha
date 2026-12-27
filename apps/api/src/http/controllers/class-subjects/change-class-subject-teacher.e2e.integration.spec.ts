import { randomUUID } from "node:crypto";
import { UserStatus } from "../../../domain/identity/enums";
import { createClassSubjectsTestApp } from "../../../test/create-class-subjects-test-app";

describe("PATCH /class-groups/:classGroupId/subjects/:classSubjectId (Prisma)", () => {
  const f = createClassSubjectsTestApp();

  it("preserves the link on replacement and retry, then returns the new teacher in the grade", async () => {
    const api = await f.gradeApi();
    const { group, assign, course } = await f.setupGroup();
    const link = await assign();
    const next = await f.teacher("Bruna");
    const change = () => api.change(group.id, link.id).send({ teacherId: next.id });
    const expected = { classSubjectId: link.id, classGroupId: group.id, subjectId: course.id, teacherId: next.id };
    await change().expect(200, expected);
    await change().expect(200, expected);
    const { body } = await api.list(group.id).expect(200);
    expect(body.items).toHaveLength(1);
    expect(body.items[0].teacher).toEqual({ teacherId: next.id, name: next.name, status: "ACTIVE" });
    expect(await f.prisma.classSubject.findMany()).toEqual([{ ...link, teacherId: next.id }]);
  });

  it("rejects invalid inputs and edits to other groups or inactive accounts", async () => {
    const api = await f.gradeApi();
    const { group, assign, course } = await f.setupGroup();
    const link = await assign();
    const other = await f.seed(2028);
    const next = await f.teacher("Bruna");
    const inactive = await f.teacher("Inativo", UserStatus.INACTIVE);
    const payload = { teacherId: next.id };
    for (const invalid of [{}, { teacherId: null }, { teacherId: "invalid" }, { ...payload, subjectId: course.id }]) {
      await api.change(group.id, link.id).send(invalid).expect(400);
    }
    await api.change(group.id, "invalid").send(payload).expect(400);
    await api.change(group.id, randomUUID()).send(payload).expect(404);
    const missing = await api.change(other.id, link.id).send(payload).expect(404);
    expect(missing.body.error.code).toBe("CLASS_SUBJECT_NOT_FOUND");
    const unavailable = await api.change(group.id, link.id).send({ teacherId: inactive.id }).expect(409);
    expect(unavailable.body.error.code).toBe("TEACHER_UNAVAILABLE");
    expect(await f.prisma.classSubject.findMany()).toEqual([link]);
  });

  it("blocks changes to a closed grade", async () => {
    const api = await f.gradeApi();
    const { group, assign } = await f.setupGroup(true);
    const link = await assign();
    const next = await f.teacher();
    const { body } = await api.change(group.id, link.id).send({ teacherId: next.id }).expect(409);
    expect(body.error.code).toBe("CLASS_GROUP_CLOSED");
    expect(await f.prisma.classSubject.findMany()).toEqual([link]);
  });
});

import { randomUUID } from "node:crypto";
import { ClassSubject } from "../../../domain/academic/entities/class-subject.entity";
import { UserRole } from "../../../domain/identity/enums";
import { unauthorizedClassGroupActors } from "../../../test/class-group-fixture";
import { classSubjectFixture } from "../../../test/class-subject-fixture";
import { ListClassSubjectsUseCase } from "./list-class-subjects.use-case";

describe("ListClassSubjectsUseCase", () => {
  async function setup(role = UserRole.COORDINATOR, inactive = false) {
    const f = await classSubjectFixture(role, inactive);
    return { ...f, useCase: new ListClassSubjectsUseCase(f.users, f.groups, f.links) };
  }

  it("distinguishes an empty grade from a missing class group", async () => {
    const f = await setup();
    const { input } = await f.setupGroup();
    expect(await f.useCase.execute(input)).toEqual({ items: [] });
    await expect(f.useCase.execute({ ...input, classGroupId: randomUUID() })).rejects.toMatchObject({
      code: "CLASS_GROUP_NOT_FOUND",
    });
  });

  it("reads only the requested historical grade and includes inactive teachers", async () => {
    const f = await setup();
    const { teacher, group, course, input, assign } = await f.setupGroup(true);
    const link = await assign();
    const other = await f.seed(2026);
    const writing = await f.subject("Redação", true);
    const current = await f.account("João");
    await f.links.create(ClassSubject.create({ classGroupId: other.id, subjectId: course.id, teacherId: current.id }));
    await f.links.create(ClassSubject.create({ classGroupId: group.id, subjectId: writing.id, teacherId: current.id }));
    teacher.deactivate(f.now);
    await f.users.save(teacher);
    await f.subjects.update(course.id, { name: "Zoologia" });

    const read = await f.useCase.execute(input);
    expect(read.items).toEqual([
      expect.objectContaining({ subject: { subjectId: writing.id.toString(), name: "Redação", allowsEssay: true } }),
      {
        classSubjectId: link.id.toString(),
        subject: { subjectId: input.subjectId, name: "Zoologia", allowsEssay: false },
        teacher: { teacherId: input.teacherId, name: teacher.name, status: "INACTIVE" },
      },
    ]);
    expect(await f.useCase.execute(input)).toEqual(read);
    expect(await f.links.findById(link.id)).toEqual(link);
  });

  it.each(unauthorizedClassGroupActors)("denies %s (inactive: %s) before accessing the grade", async (role, inactive) => {
    const f = await setup(role, inactive);
    const access = jest.spyOn(f.groups, "findById");
    const input = { coordinatorId: f.coordinatorId, classGroupId: randomUUID() };
    await expect(f.useCase.execute(input)).rejects.toMatchObject({ code: "UNAUTHORIZED", statusCode: 401 });
    expect(access).not.toHaveBeenCalled();
  });

  it("rejects an absent session or unknown account", async () => {
    const f = await setup();
    for (const id of [null, undefined, "", randomUUID()]) {
      const input = { coordinatorId: id as string, classGroupId: randomUUID() };
      await expect(f.useCase.execute(input)).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    }
  });

  it.each(["classGroupId"])("rejects invalid %s values", async (field) => {
    const f = await setup();
    const input = { coordinatorId: f.coordinatorId, classGroupId: randomUUID() };
    for (const invalid of [null, undefined, "", " ", "invalid", 123, "a".repeat(37)]) {
      await expect(f.useCase.execute({ ...input, [field]: invalid })).rejects.toMatchObject({
        code: "BAD_REQUEST",
        statusCode: 400,
      });
    }
  });
});

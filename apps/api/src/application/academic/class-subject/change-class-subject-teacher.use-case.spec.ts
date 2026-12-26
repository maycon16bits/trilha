import { randomUUID } from "node:crypto";
import { UserRole } from "../../../domain/identity/enums";
import { unauthorizedClassGroupActors } from "../../../test/class-group-fixture";
import { classSubjectFixture } from "../../../test/class-subject-fixture";
import { ChangeClassSubjectTeacherUseCase } from "./change-class-subject-teacher.use-case";

describe("ChangeClassSubjectTeacherUseCase", () => {
  async function setup(role = UserRole.COORDINATOR, inactive = false) {
    const f = await classSubjectFixture(role, inactive);
    return { ...f, useCase: new ChangeClassSubjectTeacherUseCase(f.users, f.transaction) };
  }

  it("changes only the teacher, even if the previous teacher is now inactive", async () => {
    const f = await setup();
    const { teacher, group, course, input, assign } = await f.setupGroup();
    const original = await assign();
    teacher.deactivate(f.now);
    await f.users.save(teacher);
    const next = await f.account("Bruna");
    const request = { ...input, classSubjectId: original.id.toString(), teacherId: next.id.toString() };
    const write = jest.spyOn(f.links, "updateTeacher");
    const result = await f.useCase.execute(request);
    expect(result).toEqual({
      classSubjectId: original.id.toString(),
      classGroupId: input.classGroupId,
      subjectId: input.subjectId,
      teacherId: next.id.toString(),
    });
    expect(await f.useCase.execute(request)).toEqual(result);
    expect(write).toHaveBeenCalledTimes(1);
    expect((await f.links.findByClassGroupAndSubject(group.id, course.id))?.teacherId).toEqual(next.id);
    expect(await f.links.findByClassGroupId(group.id)).toHaveLength(1);
  });

  it("skips the write when the current teacher is submitted again", async () => {
    const f = await setup();
    const { input, assign } = await f.setupGroup();
    const link = await assign();
    const write = jest.spyOn(f.links, "updateTeacher");
    const result = await f.useCase.execute({ ...input, classSubjectId: link.id.toString() });
    expect(result.teacherId).toBe(input.teacherId);
    expect(write).not.toHaveBeenCalled();
  });

  it("rejects a missing link or a link from a different group", async () => {
    const f = await setup();
    const { input, assign } = await f.setupGroup();
    const link = await assign();
    const other = await f.seed(2028);
    const teacher = await f.account("Bruna");
    const request = { ...input, teacherId: teacher.id.toString(), classSubjectId: link.id.toString() };
    for (const changes of [{ classSubjectId: randomUUID() }, { classGroupId: other.id.toString() }]) {
      await expect(f.useCase.execute({ ...request, ...changes })).rejects.toMatchObject({
        code: "CLASS_SUBJECT_NOT_FOUND",
      });
    }
    await expect(f.useCase.execute({ ...request, classGroupId: randomUUID() })).rejects.toMatchObject({
      code: "CLASS_GROUP_NOT_FOUND",
    });
    expect(await f.links.findById(link.id)).toEqual(link);
  });

  it("never changes a closed grade", async () => {
    const f = await setup();
    const { input, assign } = await f.setupGroup(true);
    const link = await assign();
    const next = await f.account("Bruna");
    const request = { ...input, classSubjectId: link.id.toString(), teacherId: next.id.toString() };
    await expect(f.useCase.execute(request)).rejects.toMatchObject({ code: "CLASS_GROUP_CLOSED" });
    expect(await f.links.findById(link.id)).toEqual(link);
  });

  it.each([
    { options: { active: false }, code: "TEACHER_UNAVAILABLE" },
    { options: { role: UserRole.COORDINATOR }, code: "TEACHER_UNAVAILABLE" },
    { options: { role: UserRole.STUDENT }, code: "TEACHER_UNAVAILABLE" },
    { options: { withProfile: false }, code: "TEACHER_PROFILE_NOT_FOUND" },
  ])("rejects an ineligible teacher %j without changing the grade", async ({ options, code }) => {
    const f = await setup();
    const { group, input, assign } = await f.setupGroup();
    const invalid = await f.account("Outro usuário", options);
    const request = { ...input, classSubjectId: (await assign()).id.toString() };
    const before = await f.links.findByClassGroupId(group.id);
    await expect(f.useCase.execute({ ...request, teacherId: invalid.id.toString() })).rejects.toMatchObject({ code });
    await expect(f.useCase.execute({ ...request, teacherId: randomUUID() })).rejects.toMatchObject({
      code: "TEACHER_PROFILE_NOT_FOUND",
    });
    expect(await f.links.findByClassGroupId(group.id)).toEqual(before);
  });

  it.each(unauthorizedClassGroupActors)("denies %s (inactive: %s) before accessing the grade", async (role, inactive) => {
    const f = await setup(role, inactive);
    const access = jest.spyOn(f.transaction, "run");
    const input = {
      coordinatorId: f.coordinatorId,
      classGroupId: randomUUID(),
      classSubjectId: randomUUID(),
      teacherId: randomUUID(),
    };
    await expect(f.useCase.execute(input)).rejects.toMatchObject({ code: "UNAUTHORIZED", statusCode: 401 });
    expect(access).not.toHaveBeenCalled();
  });

  it("rejects an absent session or unknown account", async () => {
    const f = await setup();
    for (const id of [null, undefined, "", randomUUID()]) {
      const input = {
        coordinatorId: id as string,
        classGroupId: randomUUID(),
        classSubjectId: randomUUID(),
        teacherId: randomUUID(),
      };
      await expect(f.useCase.execute(input)).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    }
  });

  it.each(["classGroupId", "classSubjectId", "teacherId"])("rejects invalid %s values", async (field) => {
    const f = await setup();
    const input = {
      coordinatorId: f.coordinatorId,
      classGroupId: randomUUID(),
      classSubjectId: randomUUID(),
      teacherId: randomUUID(),
    };
    for (const invalid of [null, undefined, "", " ", "invalid", 123, "a".repeat(37)]) {
      await expect(f.useCase.execute({ ...input, [field]: invalid })).rejects.toMatchObject({
        code: "BAD_REQUEST",
        statusCode: 400,
      });
    }
  });
});

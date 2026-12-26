import { randomUUID } from "node:crypto";
import { UserRole } from "../../../domain/identity/enums";
import { unauthorizedClassGroupActors } from "../../../test/class-group-fixture";
import { classSubjectFixture } from "../../../test/class-subject-fixture";
import { AssignClassSubjectUseCase } from "./assign-class-subject.use-case";

describe("AssignClassSubjectUseCase", () => {
  async function setup(role = UserRole.COORDINATOR, inactive = false) {
    const f = await classSubjectFixture(role, inactive);
    return { ...f, useCase: new AssignClassSubjectUseCase(f.users, f.transaction) };
  }

  it("allows the same teacher across subjects and years without modifying the catalog", async () => {
    const f = await setup();
    const { input, group, course, teacher } = await f.setupGroup();
    const otherSubject = await f.subject("Química");
    const otherGroup = await f.seed(2028);
    const first = await f.useCase.execute(input);
    expect(first).toEqual({
      classSubjectId: expect.any(String),
      classGroupId: input.classGroupId,
      subjectId: input.subjectId,
      teacherId: input.teacherId,
    });
    await f.useCase.execute({ ...input, subjectId: otherSubject.id.toString() });
    await f.useCase.execute({ ...input, classGroupId: otherGroup.id.toString() });
    expect(await f.links.findByClassGroupId(group.id)).toHaveLength(2);
    expect(await f.links.findByClassGroupId(otherGroup.id)).toHaveLength(1);
    expect((await f.links.findByClassGroupAndSubject(group.id, course.id))?.id.toString()).toBe(first.classSubjectId);
    expect(await f.subjects.findById(course.id)).toEqual(course);
    expect(await f.users.findById(teacher.id)).toEqual(teacher);
  });

  it("allows one concurrent assignment, rejecting retries with either teacher", async () => {
    const f = await setup();
    const { input, group } = await f.setupGroup();
    const other = await f.account("Carlos");
    const requests = [input, { ...input, teacherId: other.id.toString() }];
    const results = await Promise.allSettled(requests.map((request) => f.useCase.execute(request)));
    expect(results.filter((entry) => entry.status === "fulfilled")).toHaveLength(1);
    expect(results.find((entry) => entry.status === "rejected")).toMatchObject({
      reason: { code: "CLASS_SUBJECT_ALREADY_EXISTS" },
    });
    const before = await f.links.findByClassGroupId(group.id);
    expect(before).toHaveLength(1);
    for (const request of requests) {
      await expect(f.useCase.execute(request)).rejects.toMatchObject({ code: "CLASS_SUBJECT_ALREADY_EXISTS" });
    }
    expect(await f.links.findByClassGroupId(group.id)).toEqual(before);
  });

  it("refuses closed groups and preserves their grade", async () => {
    const f = await setup();
    const { input, group } = await f.setupGroup(true);
    await expect(f.useCase.execute(input)).rejects.toMatchObject({ code: "CLASS_GROUP_CLOSED" });
    expect(await f.links.findByClassGroupId(group.id)).toEqual([]);
  });

  it("rejects unavailable groups and subjects without writing", async () => {
    const f = await setup();
    const { input } = await f.setupGroup();
    const inactive = await f.subject("Biologia", false, false);
    const write = jest.spyOn(f.links, "create");
    await expect(f.useCase.execute({ ...input, classGroupId: randomUUID() })).rejects.toMatchObject({
      code: "CLASS_GROUP_NOT_FOUND",
    });
    await expect(f.useCase.execute({ ...input, subjectId: randomUUID() })).rejects.toMatchObject({
      code: "SUBJECT_NOT_FOUND",
    });
    await expect(f.useCase.execute({ ...input, subjectId: inactive.id.toString() })).rejects.toMatchObject({
      code: "SUBJECT_INACTIVE",
    });
    expect(write).not.toHaveBeenCalled();
  });

  it.each([
    { options: { active: false }, code: "TEACHER_UNAVAILABLE" },
    { options: { role: UserRole.COORDINATOR }, code: "TEACHER_UNAVAILABLE" },
    { options: { role: UserRole.STUDENT }, code: "TEACHER_UNAVAILABLE" },
    { options: { withProfile: false }, code: "TEACHER_PROFILE_NOT_FOUND" },
  ])("rejects an ineligible teacher %j without changing the grade", async ({ options, code }) => {
    const f = await setup();
    const { group, input } = await f.setupGroup();
    const invalid = await f.account("Outro usuário", options);
    const request = input;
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
      subjectId: randomUUID(),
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
        subjectId: randomUUID(),
        teacherId: randomUUID(),
      };
      await expect(f.useCase.execute(input)).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    }
  });

  it.each(["classGroupId", "subjectId", "teacherId"])("rejects invalid %s values", async (field) => {
    const f = await setup();
    const input = {
      coordinatorId: f.coordinatorId,
      classGroupId: randomUUID(),
      subjectId: randomUUID(),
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

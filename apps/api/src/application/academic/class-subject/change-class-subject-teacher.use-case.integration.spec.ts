import { randomUUID } from "node:crypto";
import { UserRole, UserStatus } from "../../../domain/identity/enums";
import { classSubjectDatabaseFixture } from "../../../test/class-subject-database-fixture";
import { ChangeClassSubjectTeacherUseCase } from "./change-class-subject-teacher.use-case";

describe("ChangeClassSubjectTeacherUseCase (Prisma)", () => {
  const f = classSubjectDatabaseFixture();
  const useCase = new ChangeClassSubjectTeacherUseCase(f.users, f.transaction);

  it("keeps the same link, lists, materials and uploader on concurrent identical changes", async () => {
    const { input, assign, responsible } = await f.setupGroup();
    const link = await assign();
    const { list, material } = await f.linkedContent(link.id, responsible.id);
    const next = await f.teacher("Maria");
    await f.prisma.user.update({ where: { id: responsible.id }, data: { status: UserStatus.INACTIVE } });
    const change = { ...input, classSubjectId: link.id, teacherId: next.id };
    const results = await Promise.all([useCase.execute(change), useCase.execute(change)]);
    const expected = {
      classSubjectId: link.id,
      classGroupId: input.classGroupId,
      subjectId: input.subjectId,
      teacherId: next.id,
    };
    expect(results).toEqual([expected, expected]);
    expect(await f.prisma.classSubject.findMany()).toEqual([{ ...link, teacherId: next.id }]);
    expect(await f.prisma.questionList.findMany()).toEqual([list]);
    expect(await f.prisma.material.findMany()).toEqual([material]);
  });

  it("preserves the original teacher for invalid candidates, missing links and cross-year changes", async () => {
    const { input, assign } = await f.setupGroup();
    const link = await assign();
    const other = await f.seed(2028);
    const next = await f.teacher("Maria");
    const inactive = await f.teacher("Inativo", UserStatus.INACTIVE);
    const noProfile = await f.teacher("Sem perfil", UserStatus.ACTIVE, false);
    const request = { ...input, classSubjectId: link.id, teacherId: next.id };
    const cases = [
      { change: { classGroupId: other.id }, code: "CLASS_SUBJECT_NOT_FOUND" },
      { change: { classSubjectId: randomUUID() }, code: "CLASS_SUBJECT_NOT_FOUND" },
      { change: { teacherId: inactive.id }, code: "TEACHER_UNAVAILABLE" },
      { change: { teacherId: input.coordinatorId }, code: "TEACHER_UNAVAILABLE" },
      { change: { teacherId: noProfile.id }, code: "TEACHER_PROFILE_NOT_FOUND" },
      { change: { teacherId: randomUUID() }, code: "TEACHER_PROFILE_NOT_FOUND" },
      { change: { teacherId: "invalid" }, code: "BAD_REQUEST" },
    ];
    for (const { change, code } of cases) {
      await expect(useCase.execute({ ...request, ...change })).rejects.toMatchObject({ code });
      expect(await f.prisma.classSubject.findMany()).toEqual([link]);
    }
  });

  it("refuses changes after the group has closed", async () => {
    const { input, assign } = await f.setupGroup(true);
    const link = await assign();
    const next = await f.teacher();
    const request = { ...input, classSubjectId: link.id, teacherId: next.id };
    await expect(useCase.execute(request)).rejects.toMatchObject({ code: "CLASS_GROUP_CLOSED" });
    expect(await f.prisma.classSubject.findMany()).toEqual([link]);
  });

  it("checks current permissions before looking up any links", async () => {
    const teacher = await f.actor(UserRole.TEACHER);
    const inactive = await f.actor(UserRole.COORDINATOR, UserStatus.INACTIVE);
    for (const coordinatorId of [teacher.id, inactive.id, randomUUID()]) {
      const input = {
        coordinatorId,
        classGroupId: randomUUID(),
        classSubjectId: randomUUID(),
        teacherId: randomUUID(),
      };
      await expect(useCase.execute(input)).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    }
    expect(await f.prisma.classSubject.count()).toBe(0);
  });
});

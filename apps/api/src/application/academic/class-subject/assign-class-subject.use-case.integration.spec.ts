import { randomUUID } from "node:crypto";
import { UserRole, UserStatus } from "../../../domain/identity/enums";
import { classSubjectDatabaseFixture } from "../../../test/class-subject-database-fixture";
import { AssignClassSubjectUseCase } from "./assign-class-subject.use-case";

describe("AssignClassSubjectUseCase (Prisma)", () => {
  const f = classSubjectDatabaseFixture();
  const useCase = new AssignClassSubjectUseCase(f.users, f.transaction);

  it("persists one association per subject and year and updates both existing counts", async () => {
    const { group, course, data, input } = await f.setupGroup();
    const other = await f.seed(2028);
    const math = await f.prisma.subject.create({ data: { name: "Matemática" } });
    const first = await useCase.execute(input);
    await useCase.execute({ ...input, subjectId: math.id });
    await useCase.execute({ ...input, classGroupId: other.id });

    const saved = await f.prisma.classSubject.findUnique({ where: { id: first.classSubjectId } });
    expect(saved).toEqual({ id: first.classSubjectId, ...data });
    expect(await f.prisma.classSubject.count({ where: { teacherId: input.teacherId } })).toBe(3);
    expect(await f.prisma.classSubject.count({ where: { subjectId: course.id } })).toBe(2);
    expect(await f.prisma.classSubject.count({ where: { classGroupId: group.id } })).toBe(2);
  });

  it("serializes competing assignments without replacing the winning teacher", async () => {
    const { input } = await f.setupGroup();
    const next = await f.teacher("Bruna");
    const attempts = await Promise.allSettled([
      useCase.execute(input),
      useCase.execute({ ...input, teacherId: next.id }),
    ]);
    const rows = await f.prisma.classSubject.findMany();
    expect(rows).toHaveLength(1);
    expect(attempts.find((item) => item.status === "fulfilled")).toMatchObject({
      value: { classSubjectId: rows[0]?.id, teacherId: rows[0]?.teacherId },
    });
    expect(attempts.find((item) => item.status === "rejected")).toMatchObject({
      reason: { code: "CLASS_SUBJECT_ALREADY_EXISTS", statusCode: 409 },
    });
  });

  it("refuses a closed year and rejects stale teacher and subject selections", async () => {
    const { input, course } = await f.setupGroup();
    const closed = await f.seed(2026, true);
    const inactive = await f.teacher("Inativo", UserStatus.INACTIVE);
    const noProfile = await f.teacher("Sem perfil", UserStatus.ACTIVE, false);
    const cases = [
      { change: { classGroupId: closed.id }, code: "CLASS_GROUP_CLOSED" },
      { change: { classGroupId: randomUUID() }, code: "CLASS_GROUP_NOT_FOUND" },
      { change: { teacherId: inactive.id }, code: "TEACHER_UNAVAILABLE" },
      { change: { teacherId: noProfile.id }, code: "TEACHER_PROFILE_NOT_FOUND" },
      { change: { teacherId: input.coordinatorId }, code: "TEACHER_UNAVAILABLE" },
      { change: { subjectId: randomUUID() }, code: "SUBJECT_NOT_FOUND" },
      { change: { subjectId: "" }, code: "BAD_REQUEST" },
    ];
    for (const { change, code } of cases) {
      await expect(useCase.execute({ ...input, ...change })).rejects.toMatchObject({ code });
    }
    await f.prisma.subject.update({ where: { id: course.id }, data: { isActive: false } });
    await expect(useCase.execute(input)).rejects.toMatchObject({ code: "SUBJECT_INACTIVE" });
    expect(await f.prisma.classSubject.count()).toBe(0);
  });

  it("checks current permissions before looking up any links", async () => {
    const teacher = await f.actor(UserRole.TEACHER);
    const inactive = await f.actor(UserRole.COORDINATOR, UserStatus.INACTIVE);
    for (const coordinatorId of [teacher.id, inactive.id, randomUUID()]) {
      const input = {
        coordinatorId,
        classGroupId: randomUUID(),
        subjectId: randomUUID(),
        teacherId: randomUUID(),
      };
      await expect(useCase.execute(input)).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    }
    expect(await f.prisma.classSubject.count()).toBe(0);
  });
});

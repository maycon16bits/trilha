import { UserRole, UserStatus } from "../../../domain/identity/enums";
import { classGroupDatabaseFixture } from "../../../test/class-group-database-fixture";
import { CreateClassGroupUseCase } from "./create-class-group.use-case";

describe("CreateClassGroupUseCase (Prisma)", () => {
  const f = classGroupDatabaseFixture();
  const create = new CreateClassGroupUseCase(f.users, f.groups);

  it("creates only the annual record and leaves the previous year open", async () => {
    const coordinator = await f.actor();
    const previous = await f.seed(2026);
    const now = new Date("2026-12-25T12:00:00Z");
    const result = await create.execute({ coordinatorId: coordinator.id, schoolYear: 2027 }, now);
    const stored = await f.prisma.classGroup.findUniqueOrThrow({ where: { id: result.classGroupId } });
    expect(stored).toEqual({
      id: result.classGroupId,
      name: "Pré Universitário - Turma de 2027",
      schoolYear: 2027,
      status: "ACTIVE",
      closedAt: null,
      createdAt: now,
    });
    expect(await f.prisma.classGroup.findUnique({ where: { id: previous.id } })).toEqual(previous);
    expect(await f.prisma.classSubject.count()).toBe(0);
    expect(await f.prisma.enrollment.count()).toBe(0);
  });

  it("preserves a closed year's links and dates on a rejected retry", async () => {
    const coordinator = await f.actor();
    const original = await f.seed(2025, true);
    await f.assign(original.id, "Biologia");
    await f.enroll(original.id);
    const input = { coordinatorId: coordinator.id, schoolYear: 2025 };
    await expect(create.execute(input)).rejects.toMatchObject({ code: "CLASS_GROUP_ALREADY_EXISTS" });
    expect(await f.prisma.classGroup.findMany()).toEqual([original]);
    expect(await f.prisma.classSubject.count({ where: { classGroupId: original.id } })).toBe(1);
    expect(await f.prisma.enrollment.count({ where: { classGroupId: original.id } })).toBe(1);
  });

  it("allows only one writer when two coordinators register the same year", async () => {
    const first = await f.actor();
    const second = await f.actor();
    const attempts = await Promise.allSettled(
      [first, second].map(({ id }) => create.execute({ coordinatorId: id, schoolYear: 2030 })),
    );
    const rows = await f.prisma.classGroup.findMany();
    expect(rows).toHaveLength(1);
    expect(attempts).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          status: "fulfilled",
          value: expect.objectContaining({ classGroupId: rows[0]?.id }),
        }),
        expect.objectContaining({
          status: "rejected",
          reason: expect.objectContaining({ code: "CLASS_GROUP_ALREADY_EXISTS", statusCode: 409 }),
        }),
      ]),
    );
  });

  it("leaves no records for invalid input or a deactivated coordinator", async () => {
    const { id: coordinatorId } = await f.actor();
    await expect(create.execute({ coordinatorId, schoolYear: 10000 })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await f.prisma.user.update({ where: { id: coordinatorId }, data: { status: UserStatus.INACTIVE } });
    await expect(create.execute({ coordinatorId, schoolYear: 2026 })).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    const teacher = await f.actor(UserRole.TEACHER);
    await expect(create.execute({ coordinatorId: teacher.id, schoolYear: 2026 })).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    });
    expect(await f.prisma.classGroup.count()).toBe(0);
  });
});

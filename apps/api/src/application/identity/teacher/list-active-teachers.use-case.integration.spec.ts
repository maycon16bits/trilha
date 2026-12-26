import { randomUUID } from "node:crypto";
import { UserRole, UserStatus } from "../../../domain/identity/enums";
import { classSubjectDatabaseFixture } from "../../../test/class-subject-database-fixture";
import { ListActiveTeachersUseCase } from "./list-active-teachers.use-case";

describe("ListActiveTeachersUseCase (Prisma)", () => {
  const f = classSubjectDatabaseFixture();
  const useCase = new ListActiveTeachersUseCase(f.users);

  it("returns eligible teachers in name order, including those already assigned", async () => {
    const { input, responsible, assign } = await f.setupGroup();
    await assign();
    const first = await f.teacher("Adriana");
    await f.teacher("Inativo", UserStatus.INACTIVE);
    await f.teacher("Sem perfil", UserStatus.ACTIVE, false);
    await f.actor(UserRole.STUDENT);
    const before = await f.prisma.classSubject.findMany();

    expect(await useCase.execute(input)).toEqual({
      items: [
        { teacherId: first.id, name: first.name },
        { teacherId: responsible.id, name: responsible.name },
      ],
    });
    expect(await f.prisma.classSubject.findMany()).toEqual(before);
  });

  it("reflects account deactivation on the next read", async () => {
    const { id: coordinatorId } = await f.actor();
    const teacher = await f.teacher();
    expect((await useCase.execute({ coordinatorId })).items).toHaveLength(1);
    await f.prisma.user.update({ where: { id: teacher.id }, data: { status: UserStatus.INACTIVE } });
    expect(await useCase.execute({ coordinatorId })).toEqual({ items: [] });
  });

  it("checks current permissions before looking up any links", async () => {
    const teacher = await f.actor(UserRole.TEACHER);
    const inactive = await f.actor(UserRole.COORDINATOR, UserStatus.INACTIVE);
    for (const coordinatorId of [teacher.id, inactive.id, randomUUID()]) {
      const input = { coordinatorId };
      await expect(useCase.execute(input)).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    }
    expect(await f.prisma.classSubject.count()).toBe(0);
  });
});

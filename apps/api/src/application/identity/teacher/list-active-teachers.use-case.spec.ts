import { randomUUID } from "node:crypto";
import { UserRole } from "../../../domain/identity/enums";
import { unauthorizedClassGroupActors } from "../../../test/class-group-fixture";
import { classSubjectFixture } from "../../../test/class-subject-fixture";
import { ListActiveTeachersUseCase } from "./list-active-teachers.use-case";

describe("ListActiveTeachersUseCase", () => {
  async function setup(role = UserRole.COORDINATOR, inactive = false) {
    const f = await classSubjectFixture(role, inactive);
    return { ...f, useCase: new ListActiveTeachersUseCase(f.users) };
  }

  it("returns no teachers for an empty directory", async () => {
    const f = await setup();
    expect(await f.useCase.execute({ coordinatorId: f.coordinatorId })).toEqual({ items: [] });
  });

  it("lists eligible teachers, including assigned teachers, with only public fields", async () => {
    const f = await setup();
    const { assign, teacher } = await f.setupGroup();
    await assign();
    const other = await f.account("Carlos Lima");
    await f.account("Inativo", { active: false });
    await f.account("Sem perfil", { withProfile: false });
    await f.account("Aluno", { role: UserRole.STUDENT });
    await f.account("Coordenação", { role: UserRole.COORDINATOR });

    const result = await f.useCase.execute({ coordinatorId: f.coordinatorId });
    expect(result.items).toEqual([
      { teacherId: teacher.id.toString(), name: "Ana Silva" },
      { teacherId: other.id.toString(), name: "Carlos Lima" },
    ]);
  });

  it("orders equal names deterministically and reflects profile removal without mutating users", async () => {
    const f = await setup();
    const a = await f.account("Ana Silva");
    const b = await f.account("Ana Silva");
    const ids = [a.id.toString(), b.id.toString()].sort();
    const input = { coordinatorId: f.coordinatorId };
    const reads = await Promise.all([f.useCase.execute(input), f.useCase.execute(input)]);
    for (const result of reads) expect(result.items.map((item) => item.teacherId)).toEqual(ids);
    f.staff.remove(a.id);
    expect((await f.useCase.execute(input)).items).toEqual([{ teacherId: b.id.toString(), name: b.name }]);
    expect(await f.users.findById(a.id)).toEqual(a);
  });

  it.each(unauthorizedClassGroupActors)("denies %s (inactive: %s) before accessing the grade", async (role, inactive) => {
    const f = await setup(role, inactive);
    const access = jest.spyOn(f.users, "findActiveTeachers");
    const input = { coordinatorId: f.coordinatorId };
    await expect(f.useCase.execute(input)).rejects.toMatchObject({ code: "UNAUTHORIZED", statusCode: 401 });
    expect(access).not.toHaveBeenCalled();
  });

  it("rejects an absent session or unknown account", async () => {
    const f = await setup();
    for (const id of [null, undefined, "", randomUUID()]) {
      const input = { coordinatorId: id as string };
      await expect(f.useCase.execute(input)).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    }
  });

  it("rejects a malformed coordinator ID", async () => {
    const f = await setup();
    await expect(f.useCase.execute({ coordinatorId: "invalid" })).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });
});

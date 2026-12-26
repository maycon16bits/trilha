import { UserRole } from "../../../domain/identity/enums";
import { classGroupDatabaseFixture } from "../../../test/class-group-database-fixture";
import { ListClassGroupsUseCase } from "./list-class-groups.use-case";

describe("ListClassGroupsUseCase (Prisma)", () => {
  const f = classGroupDatabaseFixture();
  const list = new ListClassGroupsUseCase(f.users, f.groups);

  it("searches across years without duplicating matches or counting withdrawals", async () => {
    const { id: coordinatorId } = await f.actor();
    const now = new Date("2027-01-01T02:59:59Z");
    const current = await f.seed(2026);
    const past = await f.seed(2025, true);
    await f.seed(2027);
    await f.assign(current.id, "Física", "Física Aplicada", "História");
    await f.assign(past.id, "Física");
    await f.enroll(current.id);
    await f.enroll(current.id, "WITHDRAWN");

    const input = { coordinatorId, search: " fIsIcA " };
    const result = await list.execute(input, now);
    expect(result.items).toEqual([
      expect.objectContaining({ schoolYear: 2026, isCurrentYear: true, subjectsCount: 3, studentsCount: 1 }),
      expect.objectContaining({ schoolYear: 2025, isCurrentYear: false, status: "CLOSED", closedAt: past.closedAt }),
    ]);
    expect(await list.execute(input, now)).toEqual(result);
    expect(await f.prisma.enrollment.count()).toBe(2);
    expect(await f.prisma.classSubject.count()).toBe(4);
  });

  it("uses the current catalog name while retaining the historical link", async () => {
    const { id: coordinatorId } = await f.actor();
    const past = await f.seed(2025, true);
    await f.assign(past.id, "Português");
    await f.prisma.subject.update({ where: { name: "Português" }, data: { name: "Língua Portuguesa" } });
    const result = await list.execute({ coordinatorId, search: "LINGUA" });
    expect(result.items.map((item) => item.classGroupId)).toEqual([past.id]);
    expect(await list.execute({ coordinatorId, search: "Inglês" })).toEqual({ items: [] });
  });

  it("rechecks the stored role on every request", async () => {
    const { id: coordinatorId } = await f.actor();
    expect(await list.execute({ coordinatorId })).toEqual({ items: [] });
    await f.seed(2026);
    await f.prisma.user.update({ where: { id: coordinatorId }, data: { role: UserRole.TEACHER } });
    await expect(list.execute({ coordinatorId })).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });
});

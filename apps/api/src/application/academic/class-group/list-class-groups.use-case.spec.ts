import { randomUUID } from "node:crypto";
import { UserRole } from "../../../domain/identity/enums";
import { classGroupFixture, unauthorizedClassGroupActors } from "../../../test/class-group-fixture";
import { ListClassGroupsUseCase } from "./list-class-groups.use-case";

describe("ListClassGroupsUseCase", () => {
  async function setup(role = UserRole.COORDINATOR, inactive = false) {
    const f = await classGroupFixture(role, inactive);
    return { ...f, useCase: new ListClassGroupsUseCase(f.users, f.groups) };
  }

  it("returns an empty collection when there are no groups or matches", async () => {
    const { coordinatorId, seed, useCase, now } = await setup();
    expect(await useCase.execute({ coordinatorId }, now)).toEqual({ items: [] });
    await seed(2025, true);
    expect(await useCase.execute({ coordinatorId, search: "2026" }, now)).toEqual({ items: [] });
  });

  it("sorts by descending year, including closed and future groups, without changing the data", async () => {
    const { coordinatorId, groups, seed, useCase, now } = await setup();
    const past = await seed(2025, true);
    const next = await seed(2027);
    const current = await seed(2026);
    groups.setLinks(past.id, ["Redação"], 10);
    const before = await groups.findAll();
    const result = await useCase.execute({ coordinatorId }, now);
    expect(result.items).toEqual([
      expect.objectContaining({ classGroupId: next.id.toString(), isCurrentYear: false, status: "ACTIVE" }),
      expect.objectContaining({ classGroupId: current.id.toString(), isCurrentYear: true, status: "ACTIVE" }),
      {
        classGroupId: past.id.toString(),
        name: past.name,
        schoolYear: 2025,
        status: "CLOSED",
        closedAt: past.closedAt,
        subjectsCount: 1,
        studentsCount: 10,
        isCurrentYear: false,
      },
    ]);
    for (const search of ["", "   "]) {
      expect(await useCase.execute({ coordinatorId, search }, now)).toEqual(result);
    }
    expect(await groups.findAll()).toEqual(before);
  });

  it("returns each matching year once and keeps totals for the entire group", async () => {
    const { coordinatorId, groups, seed, useCase, now } = await setup();
    const group = await seed(2025, true);
    groups.setLinks(group.id, ["Física", "Física Aplicada", "Redação"], 3);
    await seed(2026);
    for (const search of ["  FISICA ", "2025", "dação"]) {
      const { items } = await useCase.execute({ coordinatorId, search }, now);
      expect(items).toEqual([expect.objectContaining({ schoolYear: 2025, subjectsCount: 3, studentsCount: 3 })]);
    }
  });

  it("changes the current year at Recife midnight and does not fall back to another active year", async () => {
    const { coordinatorId, seed, useCase } = await setup();
    await seed(2027);
    const before = await useCase.execute({ coordinatorId }, new Date("2027-01-01T02:59:59.999Z"));
    const after = await useCase.execute({ coordinatorId }, new Date("2027-01-01T03:00:00.000Z"));
    expect(before.items[0]?.isCurrentYear).toBe(false);
    expect(after.items[0]?.isCurrentYear).toBe(true);
  });

  it.each([null, 2026, false, { term: "Física" }])("rejects non-string search %j", async (value) => {
    const { coordinatorId, useCase } = await setup();
    const input = { coordinatorId, search: value as unknown as string };
    await expect(useCase.execute(input)).rejects.toMatchObject({ code: "BAD_REQUEST", statusCode: 400 });
  });

  it.each(unauthorizedClassGroupActors)("rejects %s (inactive: %s) before accessing groups", async (role, inactive) => {
    const { coordinatorId, groups, useCase } = await setup(role, inactive);
    const lookup = jest.spyOn(groups, "findAll");
    const input = { coordinatorId };
    await expect(useCase.execute(input)).rejects.toMatchObject({ code: "UNAUTHORIZED", statusCode: 401 });
    expect(lookup).not.toHaveBeenCalled();
  });

  it("rejects a missing coordinator account or session", async () => {
    const { useCase } = await setup();
    for (const coordinatorId of [randomUUID(), "", null, undefined]) {
      const input = { coordinatorId: coordinatorId as string };
      await expect(useCase.execute(input)).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    }
  });
});

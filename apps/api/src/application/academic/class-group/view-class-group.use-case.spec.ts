import { randomUUID } from "node:crypto";
import { UserRole } from "../../../domain/identity/enums";
import { classGroupFixture, unauthorizedClassGroupActors } from "../../../test/class-group-fixture";
import { ViewClassGroupUseCase } from "./view-class-group.use-case";

describe("ViewClassGroupUseCase", () => {
  async function setup(role = UserRole.COORDINATOR, inactive = false) {
    const f = await classGroupFixture(role, inactive);
    return { ...f, useCase: new ViewClassGroupUseCase(f.users, f.groups) };
  }

  it.each([false, true])("shows the selected year without changing it (closed: %s)", async (closed) => {
    const { coordinatorId, groups, seed, useCase, now } = await setup();
    const group = await seed(2026, closed);
    await seed(2027);
    groups.setLinks(group.id, ["História", "Física"], 5);
    const before = await groups.findAll();
    const input = { coordinatorId, classGroupId: group.id.toString() };
    const expected = {
      classGroupId: input.classGroupId,
      schoolYear: 2026,
      name: group.name,
      status: closed ? "CLOSED" : "ACTIVE",
      createdAt: group.createdAt,
      closedAt: group.closedAt,
      isCurrentYear: true,
      subjectsCount: 2,
      studentsCount: 5,
    };
    const results = await Promise.all([useCase.execute(input, now), useCase.execute(input, now)]);
    expect(results).toEqual([expected, expected]);
    expect(await groups.findAll()).toEqual(before);
  });

  it("shows zero counts for a group without links", async () => {
    const { coordinatorId, seed, useCase, now } = await setup();
    const group = await seed(2027);
    const result = await useCase.execute({ coordinatorId, classGroupId: group.id.toString() }, now);
    expect(result).toMatchObject({ isCurrentYear: false, subjectsCount: 0, studentsCount: 0 });
  });

  it.each([undefined, null, "", "   ", "not-a-uuid", 2026])("rejects invalid ID %j", async (value) => {
    const { coordinatorId, useCase } = await setup();
    const input = { coordinatorId, classGroupId: value as string };
    await expect(useCase.execute(input)).rejects.toMatchObject({ code: "BAD_REQUEST", statusCode: 400 });
  });

  it("returns a domain error for a missing group", async () => {
    const { coordinatorId, useCase } = await setup();
    await expect(useCase.execute({ coordinatorId, classGroupId: randomUUID() })).rejects.toMatchObject({
      code: "CLASS_GROUP_NOT_FOUND",
      statusCode: 404,
    });
  });

  it.each(unauthorizedClassGroupActors)("rejects %s (inactive: %s) before accessing groups", async (role, inactive) => {
    const { coordinatorId, groups, useCase } = await setup(role, inactive);
    const lookup = jest.spyOn(groups, "findDetailsById");
    const input = { coordinatorId, classGroupId: randomUUID() };
    await expect(useCase.execute(input)).rejects.toMatchObject({ code: "UNAUTHORIZED", statusCode: 401 });
    expect(lookup).not.toHaveBeenCalled();
  });

  it("rejects a missing coordinator account or session", async () => {
    const { useCase } = await setup();
    for (const coordinatorId of [randomUUID(), "", null, undefined]) {
      const input = { coordinatorId: coordinatorId as string, classGroupId: randomUUID() };
      await expect(useCase.execute(input)).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    }
  });
});

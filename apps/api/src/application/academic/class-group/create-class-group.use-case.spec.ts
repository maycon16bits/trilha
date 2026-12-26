import { randomUUID } from "node:crypto";
import { UserRole } from "../../../domain/identity/enums";
import { classGroupFixture, unauthorizedClassGroupActors } from "../../../test/class-group-fixture";
import { CreateClassGroupUseCase } from "./create-class-group.use-case";

describe("CreateClassGroupUseCase", () => {
  async function setup(role = UserRole.COORDINATOR, inactive = false) {
    const f = await classGroupFixture(role, inactive);
    return { ...f, useCase: new CreateClassGroupUseCase(f.users, f.groups) };
  }

  it.each([1000, 2027, 9999])("persists only the new active group for %i", async (schoolYear) => {
    const { coordinatorId, groups, now, useCase } = await setup();
    const result = await useCase.execute({ coordinatorId, schoolYear }, now);
    const stored = await groups.findBySchoolYear(schoolYear);
    expect(result).toEqual({
      classGroupId: stored?.id.toString(),
      name: `Pré Universitário - Turma de ${schoolYear}`,
      schoolYear,
      status: "ACTIVE",
      createdAt: now,
      closedAt: null,
    });
    expect(await groups.findAll()).toEqual([{ classGroup: stored, subjectNames: [], studentsCount: 0 }]);
  });

  it("keeps the previous year active when preparing the next year", async () => {
    const { seed, coordinatorId, groups, useCase, now } = await setup();
    const previous = await seed(2026);
    await useCase.execute({ coordinatorId, schoolYear: 2027 }, now);
    expect((await groups.findById(previous.id))?.status).toBe("ACTIVE");
    expect(await groups.findAll()).toHaveLength(2);
  });

  it.each([false, true])("leaves the existing year and links intact on duplicate (closed: %s)", async (closed) => {
    const { seed, groups, coordinatorId, useCase } = await setup();
    const previous = await seed(2025, closed);
    groups.setLinks(previous.id, ["Física"], 2);
    const before = await groups.findAll();
    await expect(useCase.execute({ coordinatorId, schoolYear: 2025 })).rejects.toMatchObject({
      code: "CLASS_GROUP_ALREADY_EXISTS",
      statusCode: 409,
    });
    expect(await groups.findAll()).toEqual(before);
  });

  it.each([undefined, null, "", "2026", true, 999, 10000, 2026.1, NaN, Infinity])(
    "rejects invalid year %j without writing",
    async (value) => {
      const { coordinatorId, groups, useCase } = await setup();
      const input = { coordinatorId, schoolYear: value as number };
      await expect(useCase.execute(input)).rejects.toMatchObject({ code: "BAD_REQUEST", statusCode: 400 });
      expect(await groups.findAll()).toEqual([]);
    },
  );

  it("accepts exactly one of two concurrent requests and rejects a later retry", async () => {
    const { coordinatorId, groups, useCase, now } = await setup();
    const input = { coordinatorId, schoolYear: 2026 };
    const results = await Promise.allSettled([useCase.execute(input, now), useCase.execute(input, now)]);
    expect(results.filter((entry) => entry.status === "fulfilled")).toHaveLength(1);
    expect(results.find((entry) => entry.status === "rejected")).toMatchObject({
      reason: { code: "CLASS_GROUP_ALREADY_EXISTS" },
    });
    const saved = await groups.findBySchoolYear(input.schoolYear);
    await expect(useCase.execute(input, now)).rejects.toMatchObject({ code: "CLASS_GROUP_ALREADY_EXISTS" });
    expect(await groups.findAll()).toEqual([{ classGroup: saved, subjectNames: [], studentsCount: 0 }]);
  });

  it.each(unauthorizedClassGroupActors)("rejects %s (inactive: %s) before accessing groups", async (role, inactive) => {
    const { coordinatorId, groups, useCase } = await setup(role, inactive);
    const lookup = jest.spyOn(groups, "findBySchoolYear");
    const input = { coordinatorId, schoolYear: 2027 };
    await expect(useCase.execute(input)).rejects.toMatchObject({ code: "UNAUTHORIZED", statusCode: 401 });
    expect(lookup).not.toHaveBeenCalled();
  });

  it("rejects a missing coordinator account or session", async () => {
    const { useCase } = await setup();
    for (const coordinatorId of [randomUUID(), "", null, undefined]) {
      const input = { coordinatorId: coordinatorId as string, schoolYear: 2027 };
      await expect(useCase.execute(input)).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    }
  });
});

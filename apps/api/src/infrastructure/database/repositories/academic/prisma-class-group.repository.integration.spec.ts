import { ClassGroup } from "../../../../domain/academic/entities/class-group.entity";
import { UniqueEntityId } from "../../../../domain/shared/unique-entity-id";
import { classGroupDatabaseFixture } from "../../../../test/class-group-database-fixture";

describe("PrismaClassGroupRepository", () => {
  const f = classGroupDatabaseFixture();

  it("returns null for missing records and an empty collection before the first insert", async () => {
    const id = new UniqueEntityId();
    expect(await f.groups.findById(id)).toBeNull();
    expect(await f.groups.findBySchoolYear(2027)).toBeNull();
    expect(await f.groups.findDetailsById(id)).toBeNull();
    expect(await f.groups.findAll()).toEqual([]);
  });

  it("persists and restores an active group without links by ID and year", async () => {
    const group = ClassGroup.create({ schoolYear: 2027 }, new Date("2026-12-25T12:00:00.123Z"));
    await f.groups.create(group);
    expect(await f.groups.findById(group.id)).toEqual(group);
    expect(await f.groups.findBySchoolYear(2027)).toEqual(group);
    expect(await f.groups.findDetailsById(group.id)).toEqual({
      classGroup: group,
      subjectNames: [],
      studentsCount: 0,
    });
  });

  it.each([true, false])("enforces the unique year without a pre-check (closed: %s)", async (closed) => {
    const original = await f.seed(2025, closed);
    const group = ClassGroup.create({ schoolYear: 2025 }, new Date());
    await expect(f.groups.create(group)).rejects.toMatchObject({
      code: "CLASS_GROUP_ALREADY_EXISTS",
      statusCode: 409,
    });
    expect(await f.prisma.classGroup.findMany()).toEqual([original]);
    const restored = await f.groups.findBySchoolYear(2025);
    expect(restored?.isClosed()).toBe(closed);
    expect(restored?.closedAt).toEqual(original.closedAt);
  });

  it("counts active enrollments only, without multiplying counts by the number of subjects", async () => {
    const group = await f.seed(2026);
    const other = await f.seed(2027);
    await f.assign(group.id, "Química", "Física");
    await f.assign(other.id, "Física");
    await f.enroll(group.id);
    await f.enroll(group.id);
    await f.enroll(group.id, "WITHDRAWN");
    const details = await f.groups.findDetailsById(new UniqueEntityId(group.id));
    expect(details?.subjectNames.slice().sort()).toEqual(["Física", "Química"]);
    expect(details?.studentsCount).toBe(2);
    const all = await f.groups.findAll();
    expect(all).toHaveLength(2);
    const byId = (id: string) => all.find((item) => item.classGroup.id.toString() === id);
    expect(byId(group.id)?.studentsCount).toBe(2);
    expect(byId(other.id)).toMatchObject({ subjectNames: ["Física"], studentsCount: 0 });
  });
});

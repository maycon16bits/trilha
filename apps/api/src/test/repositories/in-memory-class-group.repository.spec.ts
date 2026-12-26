import { ClassGroup } from "../../domain/academic/entities/class-group.entity";
import { UniqueEntityId } from "../../domain/shared/unique-entity-id";
import { classGroupFixture } from "../class-group-fixture";
import { InMemoryClassGroupRepository } from "./in-memory-class-group.repository";

describe("InMemoryClassGroupRepository", () => {
  it("returns null for missing IDs and years and an empty collection for an empty database", async () => {
    const groups = new InMemoryClassGroupRepository();
    const id = new UniqueEntityId();
    expect(await groups.findById(id)).toBeNull();
    expect(await groups.findDetailsById(id)).toBeNull();
    expect(await groups.findBySchoolYear(2027)).toBeNull();
    expect(await groups.findAll()).toEqual([]);
  });

  it("finds the same historical group by ID and year and protects its school year", async () => {
    const { groups, seed, now } = await classGroupFixture();
    const group = await seed(2025, true);
    expect(await groups.findById(group.id)).toEqual(group);
    expect(await groups.findBySchoolYear(2025)).toEqual(group);
    await expect(groups.create(ClassGroup.create({ schoolYear: 2025 }, now))).rejects.toMatchObject({
      code: "CLASS_GROUP_ALREADY_EXISTS",
    });
    expect(await groups.findAll()).toHaveLength(1);
  });

  it("isolates the returned links from the stored group and from other school years", async () => {
    const { groups, seed } = await classGroupFixture();
    const first = await seed(2026);
    const second = await seed(2027);
    const names = ["Português"];
    groups.setLinks(first.id, names, 2);
    names.push("História");
    const items = await groups.findAll();
    items.find((item) => item.classGroup.id.equals(first.id))?.subjectNames.push("Física");
    expect(await groups.findDetailsById(first.id)).toEqual({
      classGroup: first,
      subjectNames: ["Português"],
      studentsCount: 2,
    });
    expect(await groups.findDetailsById(second.id)).toEqual({
      classGroup: second,
      subjectNames: [],
      studentsCount: 0,
    });
  });
});

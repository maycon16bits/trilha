import { Subject } from "../../domain/academic/entities/subject.entity";
import { UniqueEntityId } from "../../domain/shared/unique-entity-id";
import { InMemorySubjectRepository } from "./in-memory-subject.repository";

describe("InMemorySubjectRepository", () => {
  async function setup() {
    const subjects = new InMemorySubjectRepository();
    const subject = Subject.create({ name: "Matemática", allowsEssay: true }, new Date());
    await subjects.create(subject);
    return { subjects, subject };
  }

  it("returns independent copies and persists only the supplied changes", async () => {
    const { subjects, subject } = await setup();
    subject.rename("Geografia");
    const stored = await subjects.findByName(" MATEMATICA ");
    expect(stored?.name).toBe("Matemática");
    stored?.rename("Física");
    expect((await subjects.findById(subject.id))?.name).toBe("Matemática");
    const updated = await subjects.update(subject.id, { name: "Álgebra" });
    expect(updated.allowsEssay).toBe(true);
    expect(await subjects.findByName("Matemática")).toBeNull();
    expect((await subjects.findByName("algebra"))?.id).toEqual(subject.id);
  });

  it("rejects equivalent names on insert and update", async () => {
    const { subjects } = await setup();
    const duplicate = Subject.create({ name: "matematica" }, new Date());
    const other = Subject.create({ name: "Física" }, new Date());
    await subjects.create(other);
    const conflict = { code: "SUBJECT_ALREADY_EXISTS" };
    await expect(subjects.create(duplicate)).rejects.toMatchObject(conflict);
    await expect(subjects.update(other.id, { name: "MATEMÁTICA" })).rejects.toMatchObject(conflict);
    expect((await subjects.findById(other.id))?.name).toBe("Física");
  });

  it("reports usage and enforces links on deletion", async () => {
    const { subjects, subject } = await setup();
    expect(await subjects.hasLinks(subject.id)).toBe(false);
    subjects.setUsage(subject.id, { classGroupsCount: 2, questionsCount: 1 });
    expect((await subjects.findAll())[0]?.usage).toEqual({ classGroupsCount: 2, topicsCount: 0, questionsCount: 1 });
    expect(await subjects.hasLinks(subject.id)).toBe(true);
    await expect(subjects.delete(subject.id)).rejects.toMatchObject({ code: "SUBJECT_IN_USE" });
    subjects.setUsage(subject.id, {});
    await subjects.delete(subject.id);
    expect(await subjects.findById(subject.id)).toBeNull();
    expect(await subjects.findAll()).toEqual([]);
  });

  it("rejects writes to missing subjects", async () => {
    const subjects = new InMemorySubjectRepository();
    const id = new UniqueEntityId();
    const missing = { code: "SUBJECT_NOT_FOUND" };
    await expect(subjects.update(id, { name: "Física" })).rejects.toMatchObject(missing);
    await expect(subjects.delete(id)).rejects.toMatchObject(missing);
  });
});

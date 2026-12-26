import { ClassSubject } from "../../domain/academic/entities/class-subject.entity";
import { UniqueEntityId } from "../../domain/shared/unique-entity-id";
import { classSubjectFixture } from "../class-subject-fixture";

describe("InMemoryClassSubjectRepository", () => {
  it("finds links by ID and composite key, with detached reads", async () => {
    const f = await classSubjectFixture();
    const { group, course, teacher, assign } = await f.setupGroup();
    expect(await f.links.findByClassGroupAndSubject(group.id, course.id)).toBeNull();
    const original = await assign();
    const stored = await f.links.findByClassGroupAndSubject(group.id, course.id);
    expect(stored).toEqual(original);
    const next = await f.account("Bruna");
    original.changeTeacher(next.id);
    expect((await f.links.findById(original.id))?.teacherId).toEqual(teacher.id);
    await f.links.updateTeacher(original);
    expect(stored?.teacherId).toEqual(teacher.id);
    expect((await f.links.findById(original.id))?.teacherId).toEqual(next.id);
    expect((await f.links.findByClassGroupId(group.id))[0]?.teacher.name).toBe("Bruna");
  });

  it("rejects duplicate subjects and updates outside the original group", async () => {
    const f = await classSubjectFixture();
    const { group, course, assign } = await f.setupGroup();
    const original = await assign();
    const teacherId = (await f.account("Bruna")).id;
    const duplicate = ClassSubject.create({ classGroupId: group.id, subjectId: course.id, teacherId });
    await expect(f.links.create(duplicate)).rejects.toMatchObject({ code: "CLASS_SUBJECT_ALREADY_EXISTS" });
    const other = new UniqueEntityId();
    const wrong = ClassSubject.restore({ classGroupId: other, subjectId: course.id, teacherId }, original.id);
    await expect(f.links.updateTeacher(wrong)).rejects.toMatchObject({ code: "CLASS_SUBJECT_NOT_FOUND" });
    expect(await f.links.findById(original.id)).toEqual(original);
    expect(await f.links.findByClassGroupId(other)).toEqual([]);
    expect(await f.links.findById(duplicate.id)).toBeNull();
  });
});

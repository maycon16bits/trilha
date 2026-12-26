import { ClassSubject } from "../../../../domain/academic/entities/class-subject.entity";
import { UniqueEntityId } from "../../../../domain/shared/unique-entity-id";
import { classSubjectDatabaseFixture } from "../../../../test/class-subject-database-fixture";

describe("PrismaClassSubjectRepository", () => {
  const f = classSubjectDatabaseFixture();

  async function setup() {
    const { data } = await f.setupGroup();
    const ids = {
      classGroupId: new UniqueEntityId(data.classGroupId),
      teacherId: new UniqueEntityId(data.teacherId),
      subjectId: new UniqueEntityId(data.subjectId),
    };
    return { ids, link: ClassSubject.create(ids) };
  }

  it("round trips a link, maps duplicate writes and preserves the row on teacher changes", async () => {
    const { ids, link } = await setup();
    expect(await f.links.findById(link.id)).toBeNull();
    expect(await f.links.findByClassGroupAndSubject(ids.classGroupId, ids.subjectId)).toBeNull();
    await f.links.create(link);
    expect(await f.links.findById(link.id)).toEqual(link);
    expect(await f.links.findByClassGroupAndSubject(ids.classGroupId, ids.subjectId)).toEqual(link);
    const teacherId = new UniqueEntityId((await f.teacher("Maria")).id);
    await expect(f.links.create(ClassSubject.create({ ...ids, teacherId }))).rejects.toMatchObject({
      code: "CLASS_SUBJECT_ALREADY_EXISTS",
    });
    link.changeTeacher(teacherId);
    await f.links.updateTeacher(link);
    expect(await f.links.findById(link.id)).toEqual(link);
    expect(await f.links.findByClassGroupId(ids.classGroupId)).toEqual([
      {
        classSubjectId: link.id.toString(),
        subject: { subjectId: ids.subjectId.toString(), name: "Física", allowsEssay: false },
        teacher: { teacherId: teacherId.toString(), name: "Maria", status: "ACTIVE" },
      },
    ]);
  });

  it("scopes the update to the original class and subject", async () => {
    const { ids, link } = await setup();
    await f.links.create(link);
    const classGroupId = new UniqueEntityId((await f.seed(2028)).id);
    const teacherId = new UniqueEntityId((await f.teacher("Bruna")).id);
    const wrong = ClassSubject.restore({ ...ids, classGroupId, teacherId }, link.id);
    await expect(f.links.updateTeacher(wrong)).rejects.toMatchObject({ code: "CLASS_SUBJECT_NOT_FOUND" });
    expect(await f.links.findByClassGroupId(classGroupId)).toEqual([]);
    expect(await f.links.findById(link.id)).toEqual(link);
  });

  it("rolls back the insert when the unit of work fails", async () => {
    const { ids, link } = await setup();
    const writes = f.transaction.run(ids, async ({ links }) => {
      await links.create(link);
      throw new Error("abort");
    });
    await expect(writes).rejects.toThrow("abort");
    expect(await f.links.findById(link.id)).toBeNull();
  });
});

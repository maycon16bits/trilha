import { UniqueEntityId } from "../../shared/unique-entity-id";
import { ClassSubject } from "./class-subject.entity";

describe("ClassSubject", () => {
  it("creates an independent identity and changes only the teacher", () => {
    const props = {
      classGroupId: new UniqueEntityId(),
      subjectId: new UniqueEntityId(),
      teacherId: new UniqueEntityId(),
    };
    const link = ClassSubject.create(props);
    const originalId = link.id;
    const next = new UniqueEntityId();
    expect(link.changeTeacher(next)).toBe(true);
    expect(link.teacherId).toEqual(next);
    expect(link.classGroupId).toEqual(props.classGroupId);
    expect(link.subjectId).toEqual(props.subjectId);
    expect(link.id).toEqual(originalId);
    expect(props.teacherId).not.toEqual(next);
  });

  it("restores an existing link and recognizes the same teacher by ID", () => {
    const id = new UniqueEntityId();
    const teacherId = new UniqueEntityId();
    const link = ClassSubject.restore(
      { classGroupId: new UniqueEntityId(), subjectId: new UniqueEntityId(), teacherId },
      id,
    );
    expect(link.changeTeacher(new UniqueEntityId(teacherId.toString()))).toBe(false);
    expect(link.teacherId).toEqual(teacherId);
    expect(link.id).toEqual(id);
  });
});

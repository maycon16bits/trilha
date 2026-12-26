import { BaseEntity } from "../../shared/base-entity";
import type { UniqueEntityId } from "../../shared/unique-entity-id";

interface ClassSubjectProps {
  readonly classGroupId: UniqueEntityId;
  readonly subjectId: UniqueEntityId;
  teacherId: UniqueEntityId;
}

export class ClassSubject extends BaseEntity<ClassSubjectProps> {
  private constructor(props: ClassSubjectProps, id?: UniqueEntityId) {
    super({ ...props }, id);
  }

  static create(props: ClassSubjectProps): ClassSubject {
    return new ClassSubject(props);
  }

  static restore(props: ClassSubjectProps, id: UniqueEntityId): ClassSubject {
    return new ClassSubject(props, id);
  }

  get classGroupId(): UniqueEntityId {
    return this.props.classGroupId;
  }

  get subjectId(): UniqueEntityId {
    return this.props.subjectId;
  }

  get teacherId(): UniqueEntityId {
    return this.props.teacherId;
  }

  changeTeacher(teacherId: UniqueEntityId): boolean {
    if (this.teacherId.equals(teacherId)) return false;
    this.props.teacherId = teacherId;
    return true;
  }
}

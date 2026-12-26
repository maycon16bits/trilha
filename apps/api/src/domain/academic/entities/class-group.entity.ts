import { BadRequestError } from "../../errors/bad-request.error";
import { BaseEntity } from "../../shared/base-entity";
import type { UniqueEntityId } from "../../shared/unique-entity-id";
import { ClassGroupStatus } from "../enums/class-group-status.enum";

interface ClassGroupProps {
  name: string;
  schoolYear: number;
  status: ClassGroupStatus;
  closedAt: Date | null;
  createdAt: Date;
}

export class ClassGroup extends BaseEntity<ClassGroupProps> {
  private constructor(props: ClassGroupProps, id?: UniqueEntityId) {
    super(props, id);
  }

  static create({ schoolYear }: { schoolYear: number }, now: Date): ClassGroup {
    ClassGroup.assertValidSchoolYear(schoolYear);
    return new ClassGroup({
      name: `Pré Universitário - Turma de ${schoolYear}`,
      schoolYear,
      status: ClassGroupStatus.ACTIVE,
      closedAt: null,
      createdAt: new Date(now),
    });
  }

  static restore(props: ClassGroupProps, id: UniqueEntityId): ClassGroup {
    return new ClassGroup(
      { ...props, createdAt: new Date(props.createdAt), closedAt: props.closedAt && new Date(props.closedAt) },
      id,
    );
  }

  get name(): string {
    return this.props.name;
  }

  get schoolYear(): number {
    return this.props.schoolYear;
  }

  get status(): ClassGroupStatus {
    return this.props.status;
  }

  get closedAt(): Date | null {
    return this.props.closedAt && new Date(this.props.closedAt);
  }

  get createdAt(): Date {
    return new Date(this.props.createdAt);
  }

  isClosed(): boolean {
    return this.status === ClassGroupStatus.CLOSED;
  }

  private static assertValidSchoolYear(year: number): void {
    if (!Number.isInteger(year) || year < 1000 || year > 9999) {
      throw new BadRequestError("O ano letivo deve ser um número inteiro de quatro dígitos");
    }
  }
}

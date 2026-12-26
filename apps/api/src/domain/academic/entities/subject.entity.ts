import { BadRequestError } from "../../errors/bad-request.error";
import { BaseEntity } from "../../shared/base-entity";
import type { UniqueEntityId } from "../../shared/unique-entity-id";

interface SubjectProps {
  name: string;
  allowsEssay: boolean;
  isActive: boolean;
  createdAt: Date;
}

// Manter a mesma comparação da função subject_name_key no PostgreSQL.
export function subjectNameKey(name: string): string {
  return name.trim().normalize("NFD").replace(/[\u0300-\u036f]/gu, "").toLowerCase();
}

export class Subject extends BaseEntity<SubjectProps> {
  private constructor(props: SubjectProps, id?: UniqueEntityId) {
    super(props, id);
  }

  static create({ name, allowsEssay = false }: { name: string; allowsEssay?: boolean }, now: Date): Subject {
    return new Subject({
      name: Subject.validName(name),
      allowsEssay: Subject.validEssayPermission(allowsEssay),
      isActive: true,
      createdAt: new Date(now),
    });
  }

  static restore(props: SubjectProps, id: UniqueEntityId): Subject {
    return new Subject({ ...props, createdAt: new Date(props.createdAt) }, id);
  }

  get name(): string {
    return this.props.name;
  }

  get allowsEssay(): boolean {
    return this.props.allowsEssay;
  }

  get isActive(): boolean {
    return this.props.isActive;
  }

  get createdAt(): Date {
    return new Date(this.props.createdAt);
  }

  rename(name: string): void {
    this.props.name = Subject.validName(name);
  }

  setAllowsEssay(allowsEssay: boolean): void {
    this.props.allowsEssay = Subject.validEssayPermission(allowsEssay);
  }

  private static validName(value: string): string {
    const name = typeof value === "string" ? value.trim() : "";
    if (!subjectNameKey(name) || Array.from(name).length > 100 || name.includes("\0")) {
      throw new BadRequestError("O nome da disciplina deve ter entre 1 e 100 caracteres");
    }
    return name;
  }

  private static validEssayPermission(value: boolean): boolean {
    if (typeof value !== "boolean") throw new BadRequestError("Informe se a disciplina permite redações");
    return value;
  }
}

import type { ClassGroup } from "../../domain/academic/entities/class-group.entity";
import type {
  ClassGroupDetails,
  ClassGroupRepository,
} from "../../domain/academic/repositories/class-group.repository";
import { ClassGroupAlreadyExistsError } from "../../domain/errors";
import type { UniqueEntityId } from "../../domain/shared/unique-entity-id";

export class InMemoryClassGroupRepository implements ClassGroupRepository {
  private readonly groups = new Map<string, ClassGroupDetails>();

  async create(group: ClassGroup): Promise<void> {
    const id = group.id.toString();
    if (this.groups.has(id) || this.byYear(group.schoolYear)) {
      throw new ClassGroupAlreadyExistsError(group.schoolYear);
    }
    this.groups.set(id, { classGroup: group, subjectNames: [], studentsCount: 0 });
  }

  async findById(id: UniqueEntityId): Promise<ClassGroup | null> {
    return this.groups.get(id.toString())?.classGroup ?? null;
  }

  async findBySchoolYear(schoolYear: number): Promise<ClassGroup | null> {
    return this.byYear(schoolYear) ?? null;
  }

  async findAll(): Promise<ClassGroupDetails[]> {
    return Array.from(this.groups.values(), (item) => this.copy(item));
  }

  async findDetailsById(id: UniqueEntityId): Promise<ClassGroupDetails | null> {
    const item = this.groups.get(id.toString());
    return item ? this.copy(item) : null;
  }

  setLinks(id: UniqueEntityId, subjectNames: string[], studentsCount: number): void {
    const item = this.groups.get(id.toString());
    if (!item) throw new Error("Turma de teste inexistente");
    item.subjectNames = [...subjectNames];
    item.studentsCount = studentsCount;
  }

  private byYear(year: number): ClassGroup | undefined {
    return [...this.groups.values()].find(({ classGroup }) => classGroup.schoolYear === year)?.classGroup;
  }

  private copy(item: ClassGroupDetails): ClassGroupDetails {
    return { ...item, subjectNames: [...item.subjectNames] };
  }
}

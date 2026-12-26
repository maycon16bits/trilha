import { ClassSubject } from "../../domain/academic/entities/class-subject.entity";
import type {
  ClassSubjectRepository,
  ClassSubjectSummary,
} from "../../domain/academic/repositories/class-subject.repository";
import type { SubjectRepository } from "../../domain/academic/repositories/subject.repository";
import { ClassSubjectAlreadyExistsError, ClassSubjectNotFoundError } from "../../domain/errors";
import type { UserRepository } from "../../domain/identity/repositories";
import type { UniqueEntityId } from "../../domain/shared/unique-entity-id";

function copy(link: ClassSubject): ClassSubject {
  const { classGroupId, subjectId, teacherId } = link;
  return ClassSubject.restore({ classGroupId, subjectId, teacherId }, link.id);
}

export class InMemoryClassSubjectRepository implements ClassSubjectRepository {
  private readonly items = new Map<string, ClassSubject>();

  constructor(
    private readonly subjects: Pick<SubjectRepository, "findById">,
    private readonly users: Pick<UserRepository, "findById">,
  ) {}

  private byGroupAndSubject(classGroupId: UniqueEntityId, subjectId: UniqueEntityId) {
    return [...this.items.values()].find(
      (link) => link.classGroupId.equals(classGroupId) && link.subjectId.equals(subjectId),
    );
  }

  async create(link: ClassSubject): Promise<void> {
    if (this.items.has(link.id.toString()) || this.byGroupAndSubject(link.classGroupId, link.subjectId)) {
      throw new ClassSubjectAlreadyExistsError();
    }
    this.items.set(link.id.toString(), copy(link));
  }

  async findById(id: UniqueEntityId): Promise<ClassSubject | null> {
    const link = this.items.get(id.toString());
    return link ? copy(link) : null;
  }

  async findByClassGroupAndSubject(classGroupId: UniqueEntityId, subjectId: UniqueEntityId) {
    const link = this.byGroupAndSubject(classGroupId, subjectId);
    return link ? copy(link) : null;
  }

  async findByClassGroupId(classGroupId: UniqueEntityId): Promise<ClassSubjectSummary[]> {
    const items: ClassSubjectSummary[] = [];
    for (const link of this.items.values()) {
      if (!link.classGroupId.equals(classGroupId)) continue;
      const subject = await this.subjects.findById(link.subjectId);
      const teacher = await this.users.findById(link.teacherId);
      if (!subject || !teacher) throw new Error("Vínculo de teste sem disciplina ou professor");
      items.push({
        classSubjectId: link.id.toString(),
        subject: { subjectId: subject.id.toString(), name: subject.name, allowsEssay: subject.allowsEssay },
        teacher: { teacherId: teacher.id.toString(), name: teacher.name, status: teacher.status },
      });
    }
    return items;
  }

  async updateTeacher(link: ClassSubject): Promise<void> {
    const stored = this.items.get(link.id.toString());
    if (!stored || !stored.classGroupId.equals(link.classGroupId) || !stored.subjectId.equals(link.subjectId)) {
      throw new ClassSubjectNotFoundError();
    }
    stored.changeTeacher(link.teacherId);
  }
}

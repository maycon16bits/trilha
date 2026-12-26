import { Subject, subjectNameKey } from "../../domain/academic/entities/subject.entity";
import type {
  SubjectChanges,
  SubjectRepository,
  SubjectUsage,
} from "../../domain/academic/repositories/subject.repository";
import { SubjectAlreadyExistsError, SubjectInUseError, SubjectNotFoundError } from "../../domain/errors";
import type { UniqueEntityId } from "../../domain/shared/unique-entity-id";

function copy(subject: Subject, changes: SubjectChanges = {}): Subject {
  return Subject.restore(
    {
      name: changes.name ?? subject.name,
      allowsEssay: changes.allowsEssay ?? subject.allowsEssay,
      isActive: subject.isActive,
      createdAt: subject.createdAt,
    },
    subject.id,
  );
}

export class InMemorySubjectRepository implements SubjectRepository {
  private readonly subjects = new Map<string, Subject>();
  private readonly links = new Map<string, Partial<SubjectUsage>>();

  setUsage(id: UniqueEntityId, usage: Partial<SubjectUsage>): void {
    this.links.set(id.toString(), { ...usage });
  }

  private usage(id: UniqueEntityId): SubjectUsage {
    return { classGroupsCount: 0, topicsCount: 0, questionsCount: 0, ...this.links.get(id.toString()) };
  }

  private byName(name: string): Subject | undefined {
    const key = subjectNameKey(name);
    return [...this.subjects.values()].find((subject) => subjectNameKey(subject.name) === key);
  }

  async create(subject: Subject): Promise<void> {
    if (this.subjects.has(subject.id.toString()) || this.byName(subject.name)) throw new SubjectAlreadyExistsError();
    this.subjects.set(subject.id.toString(), copy(subject));
  }

  async findById(id: UniqueEntityId): Promise<Subject | null> {
    const subject = this.subjects.get(id.toString());
    return subject ? copy(subject) : null;
  }

  async findByName(name: string): Promise<Subject | null> {
    const subject = this.byName(name);
    return subject ? copy(subject) : null;
  }

  async findAll() {
    return [...this.subjects.values()].map((subject) => ({ subject: copy(subject), usage: this.usage(subject.id) }));
  }

  async hasLinks(id: UniqueEntityId): Promise<boolean> {
    return Object.values(this.usage(id)).some((count) => count > 0);
  }

  async update(id: UniqueEntityId, changes: SubjectChanges): Promise<Subject> {
    const stored = this.subjects.get(id.toString());
    if (!stored) throw new SubjectNotFoundError();
    const matching = changes.name === undefined ? undefined : this.byName(changes.name);
    if (matching && !matching.id.equals(id)) throw new SubjectAlreadyExistsError();
    const updated = copy(stored, changes);
    this.subjects.set(id.toString(), updated);
    return copy(updated);
  }

  async delete(id: UniqueEntityId): Promise<void> {
    if (await this.hasLinks(id)) throw new SubjectInUseError();
    if (!this.subjects.delete(id.toString())) throw new SubjectNotFoundError();
    this.links.delete(id.toString());
  }
}

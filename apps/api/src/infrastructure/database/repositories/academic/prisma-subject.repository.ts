import { Inject, Service } from "typedi";
import type { Subject } from "../../../../domain/academic/entities/subject.entity";
import type { SubjectChanges, SubjectRepository } from "../../../../domain/academic/repositories/subject.repository";
import { SubjectAlreadyExistsError, SubjectInUseError, SubjectNotFoundError } from "../../../../domain/errors";
import type { UniqueEntityId } from "../../../../domain/shared/unique-entity-id";
import { Prisma, type PrismaClient, type Subject as SubjectRow } from "../../../../generated/prisma/client";
import { subjectFromRow, subjectToRow } from "../../mappers/academic/subject.mapper";
import { PRISMA } from "../../tokens";

function throwWriteError(error: unknown): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") throw new SubjectAlreadyExistsError();
    if (error.code === "P2003") throw new SubjectInUseError();
    if (error.code === "P2025") throw new SubjectNotFoundError();
  }
  throw error;
}

@Service()
export class PrismaSubjectRepository implements SubjectRepository {
  constructor(@Inject(PRISMA) private readonly prisma: Pick<PrismaClient, "subject" | "$queryRaw">) {}

  async create(subject: Subject): Promise<void> {
    try {
      await this.prisma.subject.create({ data: subjectToRow(subject) });
    } catch (error) {
      throwWriteError(error);
    }
  }

  async findById(id: UniqueEntityId): Promise<Subject | null> {
    const row = await this.prisma.subject.findUnique({ where: { id: id.toString() } });
    return row ? subjectFromRow(row) : null;
  }

  async findByName(name: string): Promise<Subject | null> {
    const [row] = await this.prisma.$queryRaw<SubjectRow[]>`
      SELECT id, name, allows_essay AS "allowsEssay", is_active AS "isActive", created_at AS "createdAt"
      FROM subjects
      WHERE subject_name_key(name) = subject_name_key(${name.trim()})
    `;
    return row ? subjectFromRow(row) : null;
  }

  async findAll() {
    const rows = await this.prisma.subject.findMany({
      include: { _count: { select: { classSubjects: true, topics: true, questions: true } } },
    });
    return rows.map(({ _count, ...row }) => ({
      subject: subjectFromRow(row),
      usage: {
        classGroupsCount: _count.classSubjects,
        topicsCount: _count.topics,
        questionsCount: _count.questions,
      },
    }));
  }

  async hasLinks(id: UniqueEntityId): Promise<boolean> {
    const linked = await this.prisma.subject.findFirst({
      where: {
        id: id.toString(),
        OR: [{ classSubjects: { some: {} } }, { topics: { some: {} } }, { questions: { some: {} } }],
      },
      select: { id: true },
    });
    return linked !== null;
  }

  async update(id: UniqueEntityId, changes: SubjectChanges): Promise<Subject> {
    try {
      const row = await this.prisma.subject.update({ where: { id: id.toString() }, data: changes });
      return subjectFromRow(row);
    } catch (error) {
      throwWriteError(error);
    }
  }

  async delete(id: UniqueEntityId): Promise<void> {
    try {
      await this.prisma.subject.delete({ where: { id: id.toString() } });
    } catch (error) {
      throwWriteError(error);
    }
  }
}

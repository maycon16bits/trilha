import { Inject, Service } from "typedi";
import type { ClassSubject } from "../../../../domain/academic/entities/class-subject.entity";
import type {
  ClassSubjectRepository,
  ClassSubjectSummary,
} from "../../../../domain/academic/repositories/class-subject.repository";
import { ClassSubjectAlreadyExistsError, ClassSubjectNotFoundError } from "../../../../domain/errors";
import { UserStatus } from "../../../../domain/identity/enums";
import type { UniqueEntityId } from "../../../../domain/shared/unique-entity-id";
import { Prisma, type PrismaClient } from "../../../../generated/prisma/client";
import { classSubjectFromRow, classSubjectToRow } from "../../mappers/academic/class-subject.mapper";
import { PRISMA } from "../../tokens";

@Service()
export class PrismaClassSubjectRepository implements ClassSubjectRepository {
  constructor(@Inject(PRISMA) private readonly prisma: Pick<PrismaClient, "classSubject">) {}

  async create(link: ClassSubject): Promise<void> {
    try {
      await this.prisma.classSubject.create({ data: classSubjectToRow(link) });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new ClassSubjectAlreadyExistsError();
      }
      throw error;
    }
  }

  async findById(id: UniqueEntityId): Promise<ClassSubject | null> {
    const row = await this.prisma.classSubject.findUnique({ where: { id: id.toString() } });
    return row ? classSubjectFromRow(row) : null;
  }

  async findByClassGroupAndSubject(classGroupId: UniqueEntityId, subjectId: UniqueEntityId) {
    const row = await this.prisma.classSubject.findUnique({
      where: { classGroupId_subjectId: { classGroupId: classGroupId.toString(), subjectId: subjectId.toString() } },
    });
    return row ? classSubjectFromRow(row) : null;
  }

  async findByClassGroupId(classGroupId: UniqueEntityId): Promise<ClassSubjectSummary[]> {
    const rows = await this.prisma.classSubject.findMany({
      where: { classGroupId: classGroupId.toString() },
      select: {
        id: true,
        subjectId: true,
        teacherId: true,
        subject: { select: { name: true, allowsEssay: true } },
        teacher: { select: { user: { select: { name: true, status: true } } } },
      },
    });
    return rows.map(({ id, subjectId, teacherId, subject, teacher }) => ({
      classSubjectId: id,
      subject: { subjectId, name: subject.name, allowsEssay: subject.allowsEssay },
      teacher: { teacherId, name: teacher.user.name, status: UserStatus[teacher.user.status] },
    }));
  }

  async updateTeacher(link: ClassSubject): Promise<void> {
    const { id, classGroupId, subjectId, teacherId } = classSubjectToRow(link);
    const { count } = await this.prisma.classSubject.updateMany({
      where: { id, classGroupId, subjectId },
      data: { teacherId },
    });
    if (count === 0) throw new ClassSubjectNotFoundError();
  }
}

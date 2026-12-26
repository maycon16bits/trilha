import { Inject, Service } from "typedi";
import type { ClassGroup } from "../../../../domain/academic/entities/class-group.entity";
import type {
  ClassGroupDetails,
  ClassGroupRepository,
} from "../../../../domain/academic/repositories/class-group.repository";
import { ClassGroupAlreadyExistsError } from "../../../../domain/errors";
import type { UniqueEntityId } from "../../../../domain/shared/unique-entity-id";
import { Prisma, type PrismaClient } from "../../../../generated/prisma/client";
import { classGroupFromRow, classGroupToRow } from "../../mappers/academic/class-group.mapper";
import { PRISMA } from "../../tokens";

const GROUP_RELATIONS = {
  classSubjects: { select: { subject: { select: { name: true } } } },
  _count: { select: { enrollments: { where: { status: "ACTIVE" } } } },
} as const satisfies Prisma.ClassGroupInclude;

type GroupWithRelations = Prisma.ClassGroupGetPayload<{ include: typeof GROUP_RELATIONS }>;

function detailsFromRow({ classSubjects, _count, ...row }: GroupWithRelations): ClassGroupDetails {
  return {
    classGroup: classGroupFromRow(row),
    subjectNames: classSubjects.map(({ subject }) => subject.name),
    studentsCount: _count.enrollments,
  };
}

@Service()
export class PrismaClassGroupRepository implements ClassGroupRepository {
  constructor(@Inject(PRISMA) private readonly prisma: Pick<PrismaClient, "classGroup">) {}

  async create(group: ClassGroup): Promise<void> {
    try {
      await this.prisma.classGroup.create({ data: classGroupToRow(group) });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new ClassGroupAlreadyExistsError(group.schoolYear);
      }
      throw error;
    }
  }

  async findById(id: UniqueEntityId): Promise<ClassGroup | null> {
    const row = await this.prisma.classGroup.findUnique({ where: { id: id.toString() } });
    return row ? classGroupFromRow(row) : null;
  }

  async findBySchoolYear(schoolYear: number): Promise<ClassGroup | null> {
    const row = await this.prisma.classGroup.findFirst({ where: { schoolYear } });
    return row ? classGroupFromRow(row) : null;
  }

  async findAll(): Promise<ClassGroupDetails[]> {
    const rows = await this.prisma.classGroup.findMany({ include: GROUP_RELATIONS });
    return rows.map(detailsFromRow);
  }

  async findDetailsById(id: UniqueEntityId): Promise<ClassGroupDetails | null> {
    const row = await this.prisma.classGroup.findUnique({ where: { id: id.toString() }, include: GROUP_RELATIONS });
    return row ? detailsFromRow(row) : null;
  }
}

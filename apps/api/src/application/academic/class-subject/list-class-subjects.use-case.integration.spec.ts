import { randomUUID } from "node:crypto";
import { UserRole, UserStatus } from "../../../domain/identity/enums";
import { classSubjectDatabaseFixture } from "../../../test/class-subject-database-fixture";
import { ListClassSubjectsUseCase } from "./list-class-subjects.use-case";

describe("ListClassSubjectsUseCase (Prisma)", () => {
  const f = classSubjectDatabaseFixture();
  const useCase = new ListClassSubjectsUseCase(f.users, f.groups, f.links);

  it("reads a closed grade, keeps deactivated teachers and reflects catalog changes", async () => {
    const { input, responsible, course, assign } = await f.setupGroup(true);
    const link = await assign();
    const other = await f.seed(2028);
    await f.assign(other.id, "Redação");
    await f.prisma.user.update({ where: { id: responsible.id }, data: { status: UserStatus.INACTIVE } });
    await f.prisma.subject.update({ where: { id: course.id }, data: { name: "Mecânica" } });
    const result = await useCase.execute(input);
    expect(result).toEqual({
      items: [
        {
          classSubjectId: link.id,
          subject: { subjectId: course.id, name: "Mecânica", allowsEssay: false },
          teacher: { teacherId: responsible.id, name: responsible.name, status: "INACTIVE" },
        },
      ],
    });
    expect(await useCase.execute(input)).toEqual(result);
    expect(await f.prisma.classSubject.findUnique({ where: { id: link.id } })).toEqual(link);
  });

  it("distinguishes an empty grade, an unknown year and a malformed ID", async () => {
    const { input } = await f.setupGroup();
    expect(await useCase.execute(input)).toEqual({ items: [] });
    await expect(useCase.execute({ ...input, classGroupId: randomUUID() })).rejects.toMatchObject({
      code: "CLASS_GROUP_NOT_FOUND",
    });
    await expect(useCase.execute({ ...input, classGroupId: "invalid" })).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it("checks current permissions before looking up any links", async () => {
    const teacher = await f.actor(UserRole.TEACHER);
    const inactive = await f.actor(UserRole.COORDINATOR, UserStatus.INACTIVE);
    for (const coordinatorId of [teacher.id, inactive.id, randomUUID()]) {
      const input = { coordinatorId, classGroupId: randomUUID() };
      await expect(useCase.execute(input)).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    }
    expect(await f.prisma.classSubject.count()).toBe(0);
  });
});

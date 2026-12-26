import { randomUUID } from "node:crypto";
import { UserRole } from "../../../domain/identity/enums";
import { classGroupDatabaseFixture } from "../../../test/class-group-database-fixture";
import { ViewClassGroupUseCase } from "./view-class-group.use-case";

describe("ViewClassGroupUseCase (Prisma)", () => {
  const f = classGroupDatabaseFixture();
  const view = new ViewClassGroupUseCase(f.users, f.groups);

  it("reads one closed group with its original dates and only its active enrollments", async () => {
    const { id: coordinatorId } = await f.actor();
    const target = await f.seed(2025, true);
    const other = await f.seed(2026);
    await f.assign(target.id, "História");
    await f.enroll(target.id, "WITHDRAWN");
    await f.enroll(other.id);
    const input = { coordinatorId, classGroupId: target.id };
    const result = await view.execute(input, new Date("2026-06-01T00:00:00Z"));
    expect(result).toEqual({
      classGroupId: target.id,
      name: target.name,
      schoolYear: 2025,
      status: "CLOSED",
      createdAt: target.createdAt,
      closedAt: target.closedAt,
      isCurrentYear: false,
      subjectsCount: 1,
      studentsCount: 0,
    });
    expect(await f.prisma.classGroup.findUnique({ where: { id: target.id } })).toEqual(target);
  });

  it("distinguishes invalid and absent IDs and checks access before disclosing existence", async () => {
    const { id: coordinatorId } = await f.actor();
    const student = await f.actor(UserRole.STUDENT);
    const existing = await f.seed(2027);
    const missing = randomUUID();
    await expect(view.execute({ coordinatorId, classGroupId: "" })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(view.execute({ coordinatorId, classGroupId: missing })).rejects.toMatchObject({
      code: "CLASS_GROUP_NOT_FOUND",
    });
    for (const classGroupId of [existing.id, missing]) {
      await expect(view.execute({ coordinatorId: student.id, classGroupId })).rejects.toMatchObject({
        code: "UNAUTHORIZED",
      });
    }
  });
});

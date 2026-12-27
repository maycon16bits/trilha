import { randomUUID } from "node:crypto";
import { UserStatus } from "../../../domain/identity/enums";
import { createClassSubjectsTestApp } from "../../../test/create-class-subjects-test-app";
import { expectResponse, type ApiError } from "../../../test/make-request";

describe("GET /class-groups/:classGroupId/subjects (Prisma)", () => {
  const f = createClassSubjectsTestApp();

  it("keeps inactive teachers visible in closed grades and sorts subjects alphabetically", async () => {
    const api = await f.gradeApi();
    const { data, assign, group, course, responsible } = await f.setupGroup(true);
    const link = await assign();
    const writing = await f.prisma.subject.create({ data: { name: "Redação", allowsEssay: true } });
    const other = await f.teacher("Carlos");
    const second = await f.prisma.classSubject.create({
      data: { classGroupId: group.id, subjectId: writing.id, teacherId: other.id },
    });
    await f.prisma.user.update({ where: { id: data.teacherId }, data: { status: UserStatus.INACTIVE } });
    await expectResponse(api.list(group.id), 200, {
      body: {
        items: [
          {
            classSubjectId: link.id,
            subject: { subjectId: course.id, name: "Física", allowsEssay: false },
            teacher: { teacherId: responsible.id, name: "Ana Silva", status: "INACTIVE" },
          },
          {
            classSubjectId: second.id,
            subject: { subjectId: writing.id, name: "Redação", allowsEssay: true },
            teacher: { teacherId: other.id, name: "Carlos", status: "ACTIVE" },
          },
        ],
      },
      headers: { "Cache-Control": "no-store" },
    });
    await expectResponse(api.teachers(), 200, { body: { items: [{ teacherId: other.id, name: "Carlos" }] } });
  });

  it("returns an empty list for a different year and rejects invalid or absent groups", async () => {
    const api = await f.gradeApi();
    const { assign } = await f.setupGroup();
    await assign();
    const empty = await f.seed(2028);
    await expectResponse(api.list(empty.id), 200, { body: { items: [] } });
    await expectResponse(api.list("invalid"), 400);
    const { body } = await expectResponse<ApiError>(api.list(randomUUID()), 404);
    expect(body.error.code).toBe("CLASS_GROUP_NOT_FOUND");
  });
});

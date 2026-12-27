import { randomUUID } from "node:crypto";
import { UserStatus } from "../../../domain/identity/enums";
import { createClassSubjectsTestApp } from "../../../test/create-class-subjects-test-app";
import { expectResponse, makeRequest, type ApiError } from "../../../test/make-request";

describe("POST /class-groups/:classGroupId/subjects (Prisma)", () => {
  const f = createClassSubjectsTestApp();

  it("adds one link under concurrent requests and blocks deletion of the linked subject", async () => {
    const api = await f.gradeApi();
    const { data } = await f.setupGroup();
    const { classGroupId, teacherId, subjectId } = data;
    const write = () => ({ ...api.assign(classGroupId), body: { teacherId, subjectId } });
    const responses = await Promise.all([makeRequest(write()), makeRequest(write())]);
    expect(responses.map(({ status }) => status).sort()).toEqual([201, 409]);
    const saved = await f.prisma.classSubject.findFirstOrThrow();
    expect(responses.find(({ status }) => status === 201)?.body).toEqual({ classSubjectId: saved.id, ...data });
    expect(responses.find(({ status }) => status === 409)?.body).toMatchObject({
      error: { code: "CLASS_SUBJECT_ALREADY_EXISTS" },
    });
    expect(await f.prisma.classSubject.count()).toBe(1);
    const classes = await f.coordinator();
    const info = await expectResponse<{ subjectsCount: number }>(classes.view(classGroupId), 200);
    expect(info.body.subjectsCount).toBe(1);
    const blocked = await expectResponse<ApiError>(api.deleteSubject(subjectId), 409);
    expect(blocked.body.error.code).toBe("SUBJECT_IN_USE");
  });

  it("rejects missing, malformed or additional fields before saving", async () => {
    const api = await f.gradeApi();
    const { data } = await f.setupGroup();
    const { classGroupId, teacherId, subjectId } = data;
    const payloads = [
      {},
      { subjectId },
      { teacherId },
      { subjectId: null, teacherId },
      { subjectId, teacherId: "" },
      { subjectId, teacherId: 42 },
      { subjectId: "bad", teacherId },
      { subjectId, teacherId, coordinatorId: randomUUID() },
      { ...data },
    ];
    for (const payload of payloads) await expectResponse({ ...api.assign(classGroupId), body: payload }, 400);
    await expectResponse({ ...api.assign("invalid"), body: { teacherId, subjectId } }, 400);
    expect(await f.prisma.classSubject.count()).toBe(0);
  });

  it("distinguishes missing references from a closed year or an ineligible teacher", async () => {
    const api = await f.gradeApi();
    const { data, input } = await f.setupGroup();
    const { classGroupId, teacherId, subjectId } = data;
    const closed = await f.seed(2026, true);
    const inactive = await f.teacher("Inativo", UserStatus.INACTIVE);
    const cases = [
      [closed.id, subjectId, teacherId, 409, "CLASS_GROUP_CLOSED"],
      [randomUUID(), subjectId, teacherId, 404, "CLASS_GROUP_NOT_FOUND"],
      [classGroupId, randomUUID(), teacherId, 404, "SUBJECT_NOT_FOUND"],
      [classGroupId, subjectId, randomUUID(), 404, "TEACHER_PROFILE_NOT_FOUND"],
      [classGroupId, subjectId, input.coordinatorId, 409, "TEACHER_UNAVAILABLE"],
      [classGroupId, subjectId, inactive.id, 409, "TEACHER_UNAVAILABLE"],
    ] as const;
    for (const [id, subject, teacher, status, code] of cases) {
      const response = await expectResponse<ApiError>(
        { ...api.assign(id), body: { subjectId: subject, teacherId: teacher } },
        status,
      );
      expect(response.body.error.code).toBe(code);
    }
    expect(await f.prisma.classSubject.count()).toBe(0);
  });
});

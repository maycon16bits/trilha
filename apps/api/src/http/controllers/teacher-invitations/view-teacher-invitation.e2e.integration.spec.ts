import { randomUUID } from "node:crypto";
import {
  contacts,
  createTeacherInvitationsTestApp,
  teacherRoute,
} from "../../../test/create-teacher-invitations-test-app";
import { expectResponse } from "../../../test/make-request";

describe("GET /teacher-invitations/:invitationId (Prisma)", () => {
  const f = createTeacherInvitationsTestApp();

  it("recovers the original teacher link and expiration without updating the record", async () => {
    const { id, path, token, expiresAt } = await f.issue();
    const before = await f.prisma.invitation.findUniqueOrThrow({ where: { id } });
    const response = await expectResponse(f.get(path), 200, { headers: { "Cache-Control": "no-store" } });
    expect(response.body).toEqual({
      invitationId: id,
      ...contacts,
      status: "OPEN",
      linkStatus: "AVAILABLE",
      token,
      expiresAt,
      createdAt: before.createdAt.toISOString(),
    });
    expect(await f.prisma.invitation.findUniqueOrThrow({ where: { id } })).toEqual(before);
  });

  it.each(["revoked", "expired", "used"] as const)("never reveals a %s token", async (state) => {
    const { path } = await f.seed(state);
    const { body } = await expectResponse(f.get(path), 200);
    expect(body).toMatchObject({ status: state.toUpperCase(), token: null, linkStatus: "CLOSED" });
  });

  it("rejects malformed and missing identifiers", async () => {
    await expectResponse(f.get(teacherRoute + "/invalid"), 400);
    await expectResponse(f.get(teacherRoute + "/" + randomUUID()), 404);
  });

  it("rejects management of invitations belonging to the other role in both directions", async () => {
    const teacher = await f.issue();
    const student = await f.issue("student@example.com", "/invitations");
    for (const path of [teacherRoute + "/" + student.id, "/invitations/" + teacher.id]) {
      await expectResponse(f.get(path), 404);
      await expectResponse(f.post(path + "/revoke"), 404);
      await expectResponse(f.post(path + "/reissue"), 404);
    }
    const studentDetails = await expectResponse(f.get(student.path), 200);
    expect(studentDetails.body).toMatchObject({ token: student.token, status: "AWAITING_SUBMISSION" });
    expect(await f.prisma.invitation.count({ where: { revokedAt: null } })).toBe(2);
  });
});

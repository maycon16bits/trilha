import { randomUUID } from "node:crypto";
import {
  contacts,
  createTeacherInvitationsTestApp,
  teacherRoute,
} from "../../../test/create-teacher-invitations-test-app";

describe("GET /teacher-invitations/:invitationId (Prisma)", () => {
  const f = createTeacherInvitationsTestApp();

  it("recovers the original teacher link and expiration without updating the record", async () => {
    const { id, path, token, expiresAt } = await f.issue();
    const before = await f.prisma.invitation.findUniqueOrThrow({ where: { id } });
    const response = await f.get(path).expect(200).expect("Cache-Control", "no-store");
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
    const { body } = await f.get(path).expect(200);
    expect(body).toMatchObject({ status: state.toUpperCase(), token: null, linkStatus: "CLOSED" });
  });

  it("rejects malformed and missing identifiers", async () => {
    await f.get(teacherRoute + "/invalid").expect(400);
    await f.get(teacherRoute + "/" + randomUUID()).expect(404);
  });

  it("rejects management of invitations belonging to the other role in both directions", async () => {
    const teacher = await f.issue();
    const student = await f.issue("student@example.com", "/invitations");
    for (const path of [teacherRoute + "/" + student.id, "/invitations/" + teacher.id]) {
      await f.get(path).expect(404);
      await f.post(path + "/revoke").expect(404);
      await f.post(path + "/reissue").expect(404);
    }
    const studentDetails = await f.get(student.path).expect(200);
    expect(studentDetails.body).toMatchObject({ token: student.token, status: "AWAITING_SUBMISSION" });
    expect(await f.prisma.invitation.count({ where: { revokedAt: null } })).toBe(2);
  });
});

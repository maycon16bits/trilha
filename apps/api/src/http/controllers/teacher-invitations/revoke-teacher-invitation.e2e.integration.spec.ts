import {
  contacts,
  createTeacherInvitationsTestApp,
  teacherRoute,
} from "../../../test/create-teacher-invitations-test-app";

describe("POST /teacher-invitations/:invitationId/revoke (Prisma)", () => {
  const f = createTeacherInvitationsTestApp();

  it("invalidates the old token and permits a new invitation with corrected contacts", async () => {
    const { id, token, path } = await f.issue();
    const { body } = await f
      .post(path + "/revoke")
      .expect(200)
      .expect("Cache-Control", "no-store");
    expect(body).toEqual({ invitationId: id, status: "REVOKED", revokedAt: expect.any(String) });
    const stored = await f.prisma.invitation.findUniqueOrThrow({ where: { id } });
    expect(stored.revokedAt?.toISOString()).toBe(body.revokedAt);
    expect(stored.encryptedToken).toBeNull();
    expect(stored.tokenHash).toBe(f.crypto.hashToken(token));
    expect(await f.prisma.invitation.count()).toBe(1);
    await f.lookup(token).expect(400);
    const corrected = { ...contacts, phone: "81977777777" };
    const replacement = await f.post(teacherRoute).send(corrected).expect(201);
    expect(replacement.body.token).not.toBe(token);
    await f.lookup(replacement.body.token).expect(200, corrected);
  });

  it.each([
    ["revoked", 410],
    ["expired", 410],
    ["used", 409],
  ] as const)("does not modify a %s invitation", async (state, status) => {
    const { id, path } = await f.seed(state);
    const before = await f.prisma.invitation.findUniqueOrThrow({ where: { id } });
    await f.post(path + "/revoke").expect(status);
    expect(await f.prisma.invitation.findUniqueOrThrow({ where: { id } })).toEqual(before);
  });
});

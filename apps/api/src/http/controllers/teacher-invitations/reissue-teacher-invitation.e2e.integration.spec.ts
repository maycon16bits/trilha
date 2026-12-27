import { UserRole } from "../../../domain/identity/enums";
import {
  contacts,
  createTeacherInvitationsTestApp,
  teacherRoute,
} from "../../../test/create-teacher-invitations-test-app";
import { expectResponse, makeRequest, type ApiError, type IssuedInvitation } from "../../../test/make-request";

describe("POST /teacher-invitations/:invitationId/reissue (Prisma)", () => {
  const f = createTeacherInvitationsTestApp();

  it("revokes the old token and issues one recoverable invitation for the same teacher", async () => {
    const { id, path, token } = await f.seed("legacy");
    const details = await expectResponse(f.get(path), 200);
    expect(details.body).toMatchObject({ status: "OPEN", linkStatus: "UNRECOVERABLE", token: null });
    const { body } = await expectResponse<IssuedInvitation>(f.post(path + "/reissue"), 201, {
      headers: { "Cache-Control": "no-store" },
    });
    expect(body.invitationId).not.toBe(id);
    expect(body.token).not.toBe(token);
    const previous = await f.prisma.invitation.findUniqueOrThrow({ where: { id } });
    expect(previous.revokedAt).toEqual(expect.any(Date));
    expect(previous.encryptedToken).toBeNull();
    const replacement = await f.prisma.invitation.findUniqueOrThrow({ where: { id: body.invitationId } });
    expect(replacement).toMatchObject({
      ...contacts,
      role: UserRole.TEACHER,
      tokenHash: f.crypto.hashToken(body.token),
      invitedBy: f.coordinator.id,
    });
    await expectResponse(f.lookup(token), 400);
    await expectResponse(f.lookup(body.token), 200, { body: contacts });
    const next = await expectResponse(f.get(teacherRoute + "/" + body.invitationId), 200);
    expect(next.body).toMatchObject({ linkStatus: "AVAILABLE", token: body.token, expiresAt: body.expiresAt });
  });

  it("does not replace an available link", async () => {
    const { path, token } = await f.issue();
    const response = await expectResponse<ApiError>(f.post(path + "/reissue"), 409);
    expect(response.body.error.code).toBe("INVITATION_LINK_AVAILABLE");
    await expectResponse(f.lookup(token), 200, { body: contacts });
    expect(await f.prisma.invitation.count()).toBe(1);
  });

  it.each([
    ["used", 409],
    ["expired", 410],
    ["revoked", 410],
  ] as const)("rejects a %s invitation", async (state, status) => {
    const { path } = await f.seed(state);
    await expectResponse(f.post(path + "/reissue"), status);
    expect(await f.prisma.invitation.count()).toBe(1);
  });

  it("rolls back the revocation on a duplicate token hash", async () => {
    const { id, path, token } = await f.seed("legacy");
    const before = await f.prisma.invitation.findUniqueOrThrow({ where: { id } });
    const generate = jest.spyOn(f.crypto, "generateToken").mockReturnValueOnce(token);
    try {
      const response = await expectResponse<ApiError>(f.post(path + "/reissue"), 409);
      expect(response.body.error.code).toBe("INVITATION_ALREADY_EXISTS");
    } finally {
      generate.mockRestore();
    }
    expect(await f.prisma.invitation.findUniqueOrThrow({ where: { id } })).toEqual(before);
    expect(await f.prisma.invitation.count()).toBe(1);
    await expectResponse(f.lookup(token), 200, { body: contacts });
  });

  it("allows only one concurrent reissue", async () => {
    const { path } = await f.seed("legacy");
    const results = await Promise.all([makeRequest(f.post(path + "/reissue")), makeRequest(f.post(path + "/reissue"))]);
    expect(results.filter((response) => response.status === 201)).toHaveLength(1);
    expect([409, 410]).toContain(results.find((response) => response.status !== 201)?.status);
    expect(await f.prisma.invitation.count({ where: { email: contacts.email, revokedAt: null } })).toBe(1);
  });
});

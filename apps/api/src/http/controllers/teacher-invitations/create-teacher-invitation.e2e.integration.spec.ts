import request from "supertest";
import { SEVEN_DAYS_IN_MS } from "../../../application/tokens";
import { UserRole, UserStatus } from "../../../domain/identity/enums";
import {
  contacts,
  createTeacherInvitationsTestApp,
  teacherRoute,
} from "../../../test/create-teacher-invitations-test-app";

describe("POST /teacher-invitations (Prisma)", () => {
  const f = createTeacherInvitationsTestApp();

  it("persists only an invitation with normalized contacts and a recoverable teacher link", async () => {
    const { body } = await f
      .post(teacherRoute)
      .send({ email: contacts.email.toUpperCase(), phone: "(81) 98888-8888" })
      .expect(201)
      .expect("Cache-Control", "no-store");

    expect(body).toEqual({
      invitationId: expect.any(String),
      token: expect.any(String),
      expiresAt: expect.any(String),
    });
    const stored = await f.prisma.invitation.findUniqueOrThrow({ where: { id: body.invitationId } });
    expect(stored).toMatchObject({
      ...contacts,
      role: UserRole.TEACHER,
      invitedBy: f.coordinator.id,
      tokenHash: f.crypto.hashToken(body.token),
      usedAt: null,
      revokedAt: null,
      userId: null,
    });
    expect(f.cipher.decrypt(stored.encryptedToken!, stored.id)).toBe(body.token);
    expect(stored.expiresAt.toISOString()).toBe(body.expiresAt);
    expect(stored.expiresAt.getTime() - stored.createdAt.getTime()).toBe(SEVEN_DAYS_IN_MS);
    expect(await f.prisma.user.count({ where: { email: contacts.email } })).toBe(0);
    expect(await f.prisma.staffProfile.count()).toBe(1);
    expect(await f.prisma.student.count()).toBe(0);
  });

  it.each([
    { role: UserRole.TEACHER },
    { role: UserRole.COORDINATOR },
    { role: UserRole.STUDENT },
    { coordinatorId: "another-user" },
    { email: "invalid" },
    { phone: "123" },
  ])("rejects invalid or extra input %j", async (change) => {
    await f
      .post(teacherRoute)
      .send({ ...contacts, ...change })
      .expect(400);
    expect(await f.prisma.invitation.count()).toBe(0);
  });

  it("rejects missing contacts", async () => {
    await f.post(teacherRoute).send({ email: contacts.email }).expect(400);
    await f.post(teacherRoute).send({ phone: contacts.phone }).expect(400);
  });

  it("rejects an email already linked to a user", async () => {
    const { body } = await f
      .post(teacherRoute)
      .send({ ...contacts, email: f.coordinator.email })
      .expect(409);
    expect(body.error.code).toBe("USER_EMAIL_ALREADY_EXISTS");
    expect(await f.prisma.invitation.count()).toBe(0);
  });

  it.each([
    [teacherRoute, teacherRoute],
    ["/invitations", teacherRoute],
    [teacherRoute, "/invitations"],
  ])("enforces one open invitation per email from %s to %s", async (first, second) => {
    await f.issue(contacts.email, first);
    const { body } = await f
      .post(second)
      .send({ ...contacts, email: contacts.email.toUpperCase() })
      .expect(409);
    expect(body.error.code).toBe("INVITATION_ALREADY_OPEN");
    expect(await f.prisma.invitation.count()).toBe(1);
  });

  it("allows only one concurrent invitation per email across profiles", async () => {
    const results = await Promise.all([f.post(teacherRoute).send(contacts), f.post("/invitations").send(contacts)]);
    expect(results.map((result) => result.status).sort()).toEqual([201, 409]);
    expect(await f.prisma.invitation.count()).toBe(1);
  });

  it("requires a staff profile to issue an invitation", async () => {
    const actor = await f.actor(UserRole.COORDINATOR, UserStatus.ACTIVE, false);
    await request(f.app).post(teacherRoute).auth(actor.jwt, { type: "bearer" }).send(contacts).expect(401);
    expect(await f.prisma.invitation.count()).toBe(0);
  });

  it("protects all management routes and rechecks coordinator status in the database", async () => {
    const { path } = await f.issue();
    const student = await f.actor(UserRole.STUDENT);
    const teacher = await f.actor(UserRole.TEACHER);
    const inactive = await f.actor(UserRole.COORDINATOR, UserStatus.INACTIVE);
    const routes = [
      () => request(f.app).post(teacherRoute).send(contacts),
      () => request(f.app).get(teacherRoute),
      () => request(f.app).get(path),
      () => request(f.app).post(path + "/revoke"),
      () => request(f.app).post(path + "/reissue"),
    ];
    for (const route of routes) {
      await route().expect(401);
      await route().auth(student.jwt, { type: "bearer" }).expect(403);
      await route().auth(teacher.jwt, { type: "bearer" }).expect(403);
      await route().auth(inactive.jwt, { type: "bearer" }).expect(401);
    }
    expect(await f.prisma.invitation.count({ where: { revokedAt: null } })).toBe(1);
  });
});

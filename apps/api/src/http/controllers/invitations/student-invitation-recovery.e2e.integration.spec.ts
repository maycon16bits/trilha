import { Invitation, User } from "../../../domain/identity/entities";
import { UserRole } from "../../../domain/identity/enums";
import { Email, Phone } from "../../../domain/identity/value-objects";
import { UniqueEntityId } from "../../../domain/shared/unique-entity-id";
import { PrismaInvitationRepository } from "../../../infrastructure/database/repositories/prisma-invitation.repository";
import { PrismaUserRepository } from "../../../infrastructure/database/repositories/prisma-user.repository";
import { bearerHeaders, expectResponse, makeRequest, type IssuedInvitation } from "../../../test/make-request";
import { crypto, prisma, reloadApp, tokens } from "../../../test/integration-api";

describe("Invitation recovery and reissue (Prisma)", () => {
  const email = "aluno@example.com";
  const phone = "81988888888";
  const form = {
    name: "Maria Silva",
    password: "senha1234",
    birthDate: "2005-01-01",
    educationLevel: "HIGH_SCHOOL_3",
    schoolName: "Escola Estadual",
    schoolSituation: "STUDYING",
    schoolType: "PUBLIC",
    emergencyContact: { name: "Joana Silva", relationship: "mãe", phone: "81988887777", isGuardian: true },
  };
  const users = new PrismaUserRepository(prisma);
  const invitations = new PrismaInvitationRepository(prisma);

  async function actor(role = UserRole.COORDINATOR, inactive = false) {
    const user = User.create(
      { name: "Coordenação", email: `${role}-${inactive}@example.com`, phone, role, passwordHash: "unused" },
      new Date(),
    );
    if (inactive) user.deactivate(new Date());
    await users.add(user);
    if (role === UserRole.COORDINATOR) await prisma.staffProfile.create({ data: { userId: user.id.toString() } });
    return { user, jwt: tokens.sign({ sub: user.id.toString(), role }) };
  }
  async function seed(user: User, state: "open" | "revoked" | "expired" = "open") {
    const now = new Date();
    const token = crypto.generateToken();
    const invitation = Invitation.create(
      {
        role: UserRole.STUDENT,
        email: Email.create(email),
        phone: Phone.create(phone),
        tokenHash: crypto.hashToken(token),
        invitedBy: user.id,
        expiresAt: new Date(now.getTime() + (state === "expired" ? -1000 : 60000)),
      },
      new Date(now.getTime() - 2000),
    );
    if (state === "revoked") invitation.revoke(now);
    await invitations.add(invitation);
    return { invitation, token, route: `/invitations/${invitation.id.toString()}` };
  }

  it("returns the same link across app instances, then hides it after acceptance", async () => {
    const { jwt } = await actor();
    const created = await expectResponse<IssuedInvitation>(
      { method: "post", path: "/invitations", headers: bearerHeaders(jwt), body: { email, phone } },
      201,
    );
    const { invitationId, token, expiresAt } = created.body;
    const row = await prisma.invitation.findUniqueOrThrow({ where: { id: invitationId } });
    expect(row.tokenHash).toBe(crypto.hashToken(token));
    expect(row.encryptedToken).not.toBeNull();
    expect(row.encryptedToken).not.toBe(token);
    const route = `/invitations/${invitationId}`;
    const first = await expectResponse({ method: "get", path: route, headers: bearerHeaders(jwt) }, 200, {
      headers: { "Cache-Control": "no-store" },
    });
    reloadApp();
    const second = await expectResponse({ method: "get", path: route, headers: bearerHeaders(jwt) }, 200);
    expect(first.body).toMatchObject({
      invitationId,
      email,
      phone,
      token,
      expiresAt,
      status: "AWAITING_SUBMISSION",
      linkStatus: "AVAILABLE",
    });
    expect(second.body).toEqual(first.body);
    expect(first.body).not.toHaveProperty("encryptedToken");
    await expectResponse({ method: "post", path: route + "/reissue", headers: bearerHeaders(jwt) }, 409);
    await expectResponse({ method: "post", path: "/invitations/accept", body: { ...form, token } }, 201);
    const closed = await expectResponse({ method: "get", path: route, headers: bearerHeaders(jwt) }, 200);
    expect(closed.body).toMatchObject({ status: "USED", token: null, linkStatus: "CLOSED" });
    expect((await prisma.invitation.findUniqueOrThrow({ where: { id: invitationId } })).encryptedToken).toBeNull();
  });

  it("reissues a hash-only invitation and invalidates its original token", async () => {
    const { user, jwt } = await actor();
    const { route, token, invitation } = await seed(user);
    const lookup = await expectResponse({ method: "get", path: route, headers: bearerHeaders(jwt) }, 200);
    expect(lookup.body).toMatchObject({ linkStatus: "UNRECOVERABLE", token: null });
    expect(await prisma.invitation.count()).toBe(1);
    const replacement = await expectResponse<IssuedInvitation>(
      { method: "post", path: route + "/reissue", headers: bearerHeaders(jwt) },
      201,
      { headers: { "Cache-Control": "no-store" } },
    );
    expect(replacement.body.token).not.toBe(token);
    expect((await invitations.findById(invitation.id))?.revokedAt).not.toBeNull();
    expect(await prisma.invitation.count({ where: { email, revokedAt: null, usedAt: null } })).toBe(1);
    await expectResponse({ method: "post", path: "/invitations/accept", body: { ...form, token } }, 410);
    const recovered = await expectResponse(
      { method: "get", path: `/invitations/${replacement.body.invitationId}`, headers: bearerHeaders(jwt) },
      200,
    );
    expect(recovered.body).toMatchObject({ email, phone, token: replacement.body.token });
    await expectResponse(
      { method: "post", path: "/invitations/accept", body: { ...form, token: replacement.body.token } },
      201,
    );
  });

  it.each(["expired", "revoked"] as const)("does not recover or reissue %s invitations", async (state) => {
    const { user, jwt } = await actor();
    const { route } = await seed(user, state);
    const result = await expectResponse({ method: "get", path: route, headers: bearerHeaders(jwt) }, 200);
    expect(result.body).toMatchObject({ status: state.toUpperCase(), token: null, linkStatus: "CLOSED" });
    await expectResponse({ method: "post", path: route + "/reissue", headers: bearerHeaders(jwt) }, 410);
  });
  it("rejects unauthenticated, non-coordinator, inactive and unknown-id requests", async () => {
    const { user, jwt } = await actor();
    const student = await actor(UserRole.STUDENT);
    const inactive = await actor(UserRole.COORDINATOR, true);
    const { route } = await seed(user);
    for (const [method, path] of [
      ["get", route],
      ["post", route + "/reissue"],
    ] as const) {
      await expectResponse({ method, path }, 401);
      await expectResponse({ method, path, headers: bearerHeaders(student.jwt) }, 403);
      await expectResponse({ method, path, headers: bearerHeaders(inactive.jwt) }, 401);
    }
    await expectResponse(
      { method: "get", path: `/invitations/${new UniqueEntityId().toString()}`, headers: bearerHeaders(jwt) },
      404,
    );
  });
  it("rolls back replacement when insertion fails and permits only one concurrent reissue", async () => {
    const { user, jwt } = await actor();
    const { invitation, route } = await seed(user);
    const duplicate = Invitation.create(
      {
        role: invitation.role,
        email: invitation.email,
        phone: invitation.phone,
        tokenHash: invitation.tokenHash,
        invitedBy: user.id,
        expiresAt: invitation.expiresAt,
      },
      new Date(),
    );
    const previous = (await invitations.findById(invitation.id))!;
    previous.revoke(new Date());
    await expect(invitations.replace(previous, duplicate)).rejects.toMatchObject({ code: "INVITATION_ALREADY_EXISTS" });
    expect((await invitations.findById(invitation.id))?.revokedAt).toBeNull();
    const results = await Promise.all([
      makeRequest({ method: "post", path: route + "/reissue", headers: bearerHeaders(jwt) } as const),
      makeRequest({ method: "post", path: route + "/reissue", headers: bearerHeaders(jwt) } as const),
    ]);
    expect(results.filter((r) => r.status === 201)).toHaveLength(1);
    expect([409, 410]).toContain(results.find((r) => r.status !== 201)?.status);
    expect(await prisma.invitation.count({ where: { email, revokedAt: null, usedAt: null } })).toBe(1);
  });
});

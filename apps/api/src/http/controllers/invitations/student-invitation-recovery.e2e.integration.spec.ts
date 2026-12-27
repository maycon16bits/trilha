import { randomBytes } from "node:crypto";
import request from "supertest";
import { createApp } from "../../../app";
import { InvitationIssuer } from "../../../application/identity/invitations/invitation-issuer";
import {
  CreateStudentInvitationUseCase,
  AcceptStudentInvitationUseCase,
  GetStudentInvitationContactsUseCase,
  ViewStudentInvitationUseCase,
  ReissueStudentInvitationUseCase,
  RevokeStudentInvitationUseCase,
} from "../../../application/identity/student";
import { Invitation, User } from "../../../domain/identity/entities";
import { UserRole } from "../../../domain/identity/enums";
import { Email, Phone } from "../../../domain/identity/value-objects";
import { UniqueEntityId } from "../../../domain/shared/unique-entity-id";
import { createPrismaClient } from "../../../infrastructure/database/prisma";
import { PrismaInvitationRepository } from "../../../infrastructure/database/repositories/prisma-invitation.repository";
import { PrismaStaffProfileRepository } from "../../../infrastructure/database/repositories/prisma-staff-profile.repository";
import { PrismaStudentRegistrationRepository } from "../../../infrastructure/database/repositories/prisma-student-registration.repository";
import { PrismaUserRepository } from "../../../infrastructure/database/repositories/prisma-user.repository";
import { CryptoService } from "../../../infrastructure/security/crypto.service";
import { InvitationTokenCipherService } from "../../../infrastructure/security/invitation-token-cipher.service";
import { JwtAccessTokenService } from "../../../infrastructure/security/jwt-access-token.service";
import { InvitationsController } from "./invitations.controller";

describe("Invitation recovery and reissue (Prisma)", () => {
  const crypto = new CryptoService();
  const cipher = new InvitationTokenCipherService("test", new Map([["test", randomBytes(32)]]));
  const tokens = new JwtAccessTokenService(randomBytes(32));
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
  let prisma: ReturnType<typeof createPrismaClient>;
  let users: PrismaUserRepository;
  let invitations: PrismaInvitationRepository;
  let app: ReturnType<typeof createApp>;

  function makeApp() {
    const staff = new PrismaStaffProfileRepository(prisma);
    const issuer = new InvitationIssuer(users, staff, invitations, crypto, cipher);
    return createApp({
      prisma,
      accessTokenVerifier: tokens,
      controllers: [InvitationsController],
      services: [
        { id: RevokeStudentInvitationUseCase, value: null },
        { id: GetStudentInvitationContactsUseCase, value: null },
        {
          id: CreateStudentInvitationUseCase,
          value: new CreateStudentInvitationUseCase(issuer),
        },
        {
          id: AcceptStudentInvitationUseCase,
          value: new AcceptStudentInvitationUseCase(
            invitations,
            crypto,
            users,
            new PrismaStudentRegistrationRepository(prisma),
          ),
        },
        {
          id: ViewStudentInvitationUseCase,
          value: new ViewStudentInvitationUseCase(users, invitations, cipher, crypto),
        },
        {
          id: ReissueStudentInvitationUseCase,
          value: new ReissueStudentInvitationUseCase(issuer),
        },
      ],
    });
  }
  beforeAll(() => {
    if (!process.env.TEST_DATABASE_URL) throw new Error("TEST_DATABASE_URL não foi configurada");
    prisma = createPrismaClient(process.env.TEST_DATABASE_URL);
    users = new PrismaUserRepository(prisma);
    invitations = new PrismaInvitationRepository(prisma);
    app = makeApp();
  });
  afterAll(async () => {
    await prisma?.$disconnect();
  });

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
    const created = await request(app)
      .post("/invitations")
      .auth(jwt, { type: "bearer" })
      .send({ email, phone })
      .expect(201);
    const { invitationId, token, expiresAt } = created.body;
    const row = await prisma.invitation.findUniqueOrThrow({ where: { id: invitationId } });
    expect(row.tokenHash).toBe(crypto.hashToken(token));
    expect(row.encryptedToken).not.toBeNull();
    expect(row.encryptedToken).not.toBe(token);
    const route = `/invitations/${invitationId}`;
    const first = await request(app)
      .get(route)
      .auth(jwt, { type: "bearer" })
      .expect(200)
      .expect("Cache-Control", "no-store");
    const second = await request(makeApp()).get(route).auth(jwt, { type: "bearer" }).expect(200);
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
    await request(app)
      .post(route + "/reissue")
      .auth(jwt, { type: "bearer" })
      .expect(409);
    await request(app)
      .post("/invitations/accept")
      .send({ ...form, token })
      .expect(201);
    const closed = await request(app).get(route).auth(jwt, { type: "bearer" }).expect(200);
    expect(closed.body).toMatchObject({ status: "USED", token: null, linkStatus: "CLOSED" });
    expect((await prisma.invitation.findUniqueOrThrow({ where: { id: invitationId } })).encryptedToken).toBeNull();
  });

  it("reissues a hash-only invitation and invalidates its original token", async () => {
    const { user, jwt } = await actor();
    const { route, token, invitation } = await seed(user);
    const lookup = await request(app).get(route).auth(jwt, { type: "bearer" }).expect(200);
    expect(lookup.body).toMatchObject({ linkStatus: "UNRECOVERABLE", token: null });
    expect(await prisma.invitation.count()).toBe(1);
    const replacement = await request(app)
      .post(route + "/reissue")
      .auth(jwt, { type: "bearer" })
      .expect(201)
      .expect("Cache-Control", "no-store");
    expect(replacement.body.token).not.toBe(token);
    expect((await invitations.findById(invitation.id))?.revokedAt).not.toBeNull();
    expect(await prisma.invitation.count({ where: { email, revokedAt: null, usedAt: null } })).toBe(1);
    await request(app)
      .post("/invitations/accept")
      .send({ ...form, token })
      .expect(410);
    const recovered = await request(app)
      .get(`/invitations/${replacement.body.invitationId}`)
      .auth(jwt, { type: "bearer" })
      .expect(200);
    expect(recovered.body).toMatchObject({ email, phone, token: replacement.body.token });
    await request(app)
      .post("/invitations/accept")
      .send({ ...form, token: replacement.body.token })
      .expect(201);
  });

  it.each(["expired", "revoked"] as const)("does not recover or reissue %s invitations", async (state) => {
    const { user, jwt } = await actor();
    const { route } = await seed(user, state);
    const result = await request(app).get(route).auth(jwt, { type: "bearer" }).expect(200);
    expect(result.body).toMatchObject({ status: state.toUpperCase(), token: null, linkStatus: "CLOSED" });
    await request(app)
      .post(route + "/reissue")
      .auth(jwt, { type: "bearer" })
      .expect(410);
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
      await request(app)[method](path).expect(401);
      await request(app)[method](path).auth(student.jwt, { type: "bearer" }).expect(403);
      await request(app)[method](path).auth(inactive.jwt, { type: "bearer" }).expect(401);
    }
    await request(app).get(`/invitations/${new UniqueEntityId().toString()}`).auth(jwt, { type: "bearer" }).expect(404);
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
      request(app)
        .post(route + "/reissue")
        .auth(jwt, { type: "bearer" }),
      request(app)
        .post(route + "/reissue")
        .auth(jwt, { type: "bearer" }),
    ]);
    expect(results.filter((r) => r.status === 201)).toHaveLength(1);
    expect([409, 410]).toContain(results.find((r) => r.status !== 201)?.status);
    expect(await prisma.invitation.count({ where: { email, revokedAt: null, usedAt: null } })).toBe(1);
  });
});

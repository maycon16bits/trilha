import { Invitation } from "../../../domain/identity/entities/invitation.entity";
import { User } from "../../../domain/identity/entities/user.entity";
import { UserRole } from "../../../domain/identity/enums";
import { Email, Phone } from "../../../domain/identity/value-objects";
import { PrismaInvitationRepository } from "../../../infrastructure/database/repositories/prisma-invitation.repository";
import { PrismaUserRepository } from "../../../infrastructure/database/repositories/prisma-user.repository";
import { expectResponse, type ApiError } from "../../../test/make-request";
import { crypto, prisma } from "../../../test/integration-api";

describe("POST /invitations/accept", () => {
  const route = "/invitations/accept";
  const email = "aluna@example.com";
  const phone = "81999998888";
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

  async function seedInvitation(state: "open" | "expired" | "revoked" = "open") {
    const now = new Date();
    const coordinator = User.create(
      { name: "Coordenação", email: "coord@example.com", phone, role: UserRole.COORDINATOR, passwordHash: "unused" },
      now,
    );
    await users.add(coordinator);
    await prisma.staffProfile.create({ data: { userId: coordinator.id.toString() } });

    const token = crypto.generateToken();
    const createdAt = new Date(now.getTime() - 120_000);
    const expiresAt = new Date(now.getTime() + (state === "expired" ? -60_000 : 60_000));
    const invitation = Invitation.create(
      {
        role: UserRole.STUDENT,
        email: Email.create(email),
        phone: Phone.create(phone),
        tokenHash: crypto.hashToken(token),
        invitedBy: coordinator.id,
        expiresAt,
      },
      createdAt,
    );
    if (state === "revoked") invitation.revoke(now);
    await invitations.add(invitation);
    return { token, invitation };
  }

  it("accepts a valid invitation without a JWT and rejects reuse", async () => {
    const { token, invitation } = await seedInvitation();
    const response = await expectResponse<{ userId: string }>(
      { method: "post", path: route, body: { ...form, token } },
      201,
      { headers: { "Cache-Control": "no-store" } },
    );

    const { userId } = response.body;
    expect(response.body).toEqual({ userId: expect.any(String), approvalStatus: "PENDING" });
    const account = await prisma.user.findUniqueOrThrow({
      where: { id: userId },
      include: { student: { include: { emergencyContact: true } }, invitation: true },
    });
    expect(account).toMatchObject({
      email,
      phone,
      status: "ACTIVE",
      role: "STUDENT",
      student: {
        birthDate: new Date(form.birthDate),
        approvalStatus: "PENDING",
        emergencyContact: { name: "Joana Silva", isGuardian: true },
      },
      invitation: { id: invitation.id.toString(), usedAt: expect.any(Date), userId },
    });
    expect(await crypto.verifyPassword(form.password, account.passwordHash)).toBe(true);

    const repeated = await expectResponse<ApiError>({ method: "post", path: route, body: { ...form, token } }, 409);
    expect(repeated.body.error.code).toBe("INVITATION_ALREADY_USED");
    await expect(prisma.user.count({ where: { email } })).resolves.toBe(1);
  });

  it.each([
    { birthDate: "2005-02-30" },
    { emergencyContact: { ...form.emergencyContact, isGuardian: "true" } },
    { email: "outro@example.com" },
  ])("rejects invalid request fields %j without consuming the invitation", async (invalidFields) => {
    const { token, invitation } = await seedInvitation();

    const response = await expectResponse<ApiError>(
      { method: "post", path: route, body: { ...form, token, ...invalidFields } },
      400,
    );

    expect(response.body.error.code).toBe("VALIDATION_ERROR");
    await expect(prisma.user.count({ where: { email } })).resolves.toBe(0);
    await expect(invitations.findByTokenHash(invitation.tokenHash)).resolves.toMatchObject({ usedAt: null });
  });

  it.each([
    ["expired", "INVITATION_EXPIRED"],
    ["revoked", "INVITATION_REVOKED"],
  ] as const)("rejects an %s invitation", async (state, code) => {
    const { token } = await seedInvitation(state);

    const response = await expectResponse<ApiError>({ method: "post", path: route, body: { ...form, token } }, 410);

    expect(response.body.error.code).toBe(code);
    await expect(prisma.user.count({ where: { email } })).resolves.toBe(0);
  });

  it("rejects an unknown token", async () => {
    const response = await expectResponse<ApiError>(
      { method: "post", path: route, body: { ...form, token: crypto.generateToken() } },
      400,
    );

    expect(response.body.error.code).toBe("INVALID_INVITATION");
  });
});

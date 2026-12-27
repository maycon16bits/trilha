import { UserRole } from "../../../domain/identity/enums";
import { bearerHeaders, expectResponse, type ApiError, type IssuedInvitation } from "../../../test/make-request";
import { prisma, tokens } from "../../../test/integration-api";

describe("POST /invitations/contacts (Prisma)", () => {
  const route = "/invitations/contacts";
  const contacts = { email: "aluno@example.com", phone: "81988888888" };
  const invalid = { error: { code: "INVALID_INVITATION", message: "Convite inválido" } };

  async function createInvitation() {
    const coordinator = await prisma.user.create({
      data: {
        name: "Coordenação",
        email: "coord@example.com",
        phone: "81999999999",
        role: UserRole.COORDINATOR,
        passwordHash: "unused",
        staffProfile: { create: {} },
      },
    });
    const jwt = tokens.sign({ sub: coordinator.id, role: UserRole.COORDINATOR });
    const { body } = await expectResponse<IssuedInvitation>(
      { method: "post", path: "/invitations", headers: bearerHeaders(jwt), body: contacts },
      201,
    );
    return { id: body.invitationId, token: body.token };
  }

  function lookup(token: string) {
    return { method: "post", path: route, body: { token } } as const;
  }

  function accept(token: string) {
    return {
      method: "post",
      path: "/invitations/accept",
      body: {
        token,
        name: "Maria Silva",
        password: "senha1234",
        birthDate: "2005-01-01",
        educationLevel: "HIGH_SCHOOL_3",
        schoolName: "Escola Estadual",
        schoolSituation: "STUDYING",
        schoolType: "PUBLIC",
        emergencyContact: { name: "Joana Silva", relationship: "mãe", phone: "81988887777", isGuardian: true },
      },
    } as const;
  }

  it("preserves the invitation across two lookups and hides contacts after acceptance", async () => {
    const { id, token } = await createInvitation();
    const before = await prisma.invitation.findUniqueOrThrow({ where: { id } });
    await expectResponse(lookup(token), 200, { body: contacts, headers: { "Cache-Control": "no-store" } });
    await expectResponse(lookup(token), 200, { body: contacts });
    expect(await prisma.invitation.findUniqueOrThrow({ where: { id } })).toEqual(before);
    expect(await prisma.user.count({ where: { email: contacts.email } })).toBe(0);

    const { body } = await expectResponse<{ userId: string }>(accept(token), 201);
    expect(await prisma.invitation.findUniqueOrThrow({ where: { id } })).toMatchObject({
      usedAt: expect.any(Date),
      userId: body.userId,
    });
    await expectResponse(lookup(token), 400, { body: invalid });
  });

  it("does not disclose an open invitation for an unknown token", async () => {
    const { token } = await createInvitation();
    await expectResponse(lookup(token + "x"), 400, { body: invalid });
  });

  it.each([
    ["revoked", () => ({ revokedAt: new Date(), encryptedToken: null })],
    ["expired", () => ({ createdAt: new Date(Date.now() - 120_000), expiresAt: new Date(Date.now() - 60_000) })],
    ["teacher", () => ({ role: UserRole.TEACHER })],
  ] as const)("does not reveal or change a %s invitation", async (_state, changes) => {
    const { id, token } = await createInvitation();
    const before = await prisma.invitation.update({ where: { id }, data: changes() });
    await expectResponse(lookup(token), 400, { body: invalid });
    expect(await prisma.invitation.findUniqueOrThrow({ where: { id } })).toEqual(before);
  });

  it.each([{}, { token: "" }, { token: "   " }, { token: 123 }, { token: null }])(
    "rejects invalid input %j",
    async (body) => {
      const response = await expectResponse<ApiError>({ method: "post", path: route, body }, 400);
      expect(response.body.error.code).toBe("VALIDATION_ERROR");
    },
  );

  it("rejects extra fields without echoing their values or the valid token", async () => {
    const { token } = await createInvitation();
    const response = await expectResponse<ApiError>({ method: "post", path: route, body: { token, ...contacts } }, 400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
    for (const value of [token, contacts.email, contacts.phone])
      expect(JSON.stringify(response.body)).not.toContain(value);
  });

  it("limits lookups to 20 per IP per minute without blocking acceptance", async () => {
    const { token } = await createInvitation();
    for (let i = 0; i < 20; i++) await expectResponse(lookup(token), 200, { body: contacts });
    const response = await expectResponse<ApiError>(lookup(token), 429, { headers: { "Retry-After": /\d+/ } });
    expect(response.body.error.code).toBe("RATE_LIMITED");
    await expectResponse(accept(token), 201);
  });
});

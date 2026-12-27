import { createHmac } from "node:crypto";
import { User } from "../../../domain/identity/entities/user.entity";
import { UserRole } from "../../../domain/identity/enums";
import { PrismaUserRepository } from "../../../infrastructure/database/repositories/prisma-user.repository";
import { expectResponse, type ApiError } from "../../../test/make-request";
import { crypto, key, prisma } from "../../../test/integration-api";

describe("POST /auth/login", () => {
  const credentials = { email: "usuario@example.com", password: "Senha-segura-123" };
  const users = new PrismaUserRepository(prisma);
  let passwordHash: string;

  beforeAll(async () => {
    passwordHash = await crypto.hashPassword(credentials.password);
  });

  async function addUser(role = UserRole.STUDENT) {
    const now = new Date();
    const user = User.create(
      { name: "Usuário", email: credentials.email, phone: "81999999999", passwordHash, role },
      now,
    );
    await users.add(user);
    return user;
  }

  it("invalidates the current session on logout", async () => {
    await addUser();
    const login = await expectResponse<{ accessToken: string }>(
      { method: "post", path: "/auth/login", body: credentials },
      200,
    );
    const authorization = "Bearer " + login.body.accessToken;
    await expectResponse({ method: "post", path: "/auth/logout", headers: { Authorization: authorization } }, 204);
    await expectResponse({ method: "post", path: "/auth/logout", headers: { Authorization: authorization } }, 401);
  });

  it("returns a signed JWT with the stored user ID and role", async () => {
    const user = await addUser(UserRole.COORDINATOR);
    const response = await expectResponse<{ accessToken: string }>(
      { method: "post", path: "/auth/login", body: { ...credentials, email: ` ${credentials.email.toUpperCase()} ` } },
      200,
      { headers: { "Cache-Control": "no-store" } },
    );

    expect(response.body).toEqual({ accessToken: expect.any(String) });
    const parts: string[] = response.body.accessToken.split(".");
    expect(parts).toHaveLength(3);
    const [header, payload, signature] = parts as [string, string, string];
    expect(signature).toBe(createHmac("sha256", key).update(`${header}.${payload}`).digest("base64url"));
    expect(JSON.parse(Buffer.from(payload, "base64url").toString())).toMatchObject({
      sub: user.id.toString(),
      role: UserRole.COORDINATOR,
    });
  });

  it("returns the same 401 response for a wrong password, an unknown email or an inactive account", async () => {
    const user = await addUser();
    const wrongPassword = await expectResponse<ApiError>(
      { method: "post", path: "/auth/login", body: { ...credentials, password: "incorreta" } },
      401,
    );
    const unknownEmail = await expectResponse<ApiError>(
      { method: "post", path: "/auth/login", body: { ...credentials, email: "desconhecido@example.com" } },
      401,
    );

    user.deactivate(new Date());
    await users.save(user);
    const inactive = await expectResponse<ApiError>({ method: "post", path: "/auth/login", body: credentials }, 401);

    expect(wrongPassword.body).toEqual({ error: { code: "INVALID_CREDENTIALS", message: "Credenciais inválidas" } });
    expect(unknownEmail.body).toEqual(wrongPassword.body);
    expect(inactive.body).toEqual(wrongPassword.body);
  });

  it.each([
    ["an invalid email address", { ...credentials, email: "inválido" }],
    ["a missing password", { email: credentials.email }],
    ["a role supplied in the request body", { ...credentials, role: UserRole.COORDINATOR }],
  ])("returns 400 for %s", async (_case, body) => {
    const response = await expectResponse<ApiError>({ method: "post", path: "/auth/login", body }, 400);

    expect(response.body).toMatchObject({ error: { code: "VALIDATION_ERROR" } });
  });
});

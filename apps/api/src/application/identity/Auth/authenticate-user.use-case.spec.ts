import { createHmac, randomBytes } from "node:crypto";
import { CryptoService, JwtAccessTokenService } from "../../../infrastructure/security";
import { InMemoryUserRepository } from "../../../test/repositories/in-memory-user.repository";
import { AuthenticateUserUseCase } from "./authenticate-user.use-case";
import { User } from "../../../domain/identity/entities";
import { UserRole } from "../../../domain/identity/enums";

describe("AuthenticateUserUseCase", () => {
  const email = "usuario@example.com";
  const password = "Senha-segura-123";
  const invalidCredentials = { statusCode: 401, code: "INVALID_CREDENTIALS" };
  const crypto = new CryptoService();
  let passwordHash: string;
  let users: InMemoryUserRepository;
  let key: Buffer;
  let useCase: AuthenticateUserUseCase;

  beforeAll(async () => {
    passwordHash = await crypto.hashPassword(password);
  });

  beforeEach(() => {
    users = new InMemoryUserRepository();
    key = randomBytes(32);
    useCase = new AuthenticateUserUseCase(users, crypto, new JwtAccessTokenService(key));
  });

  async function addUser(role: UserRole): Promise<User> {
    const user = User.create({ name: "Usuário", email, passwordHash, role, phone: "81999999999" }, new Date());
    await users.add(user);
    return user;
  }

  it.each(Object.values(UserRole))("emite um JWT assinado com a role %s", async (role) => {
    const user = await addUser(role);
    const { accessToken } = await useCase.execute({ email: ` ${email.toUpperCase()} `, password });
    const [header, payload, signature] = accessToken.split(".") as [string, string, string];

    expect(JSON.parse(Buffer.from(header, "base64url").toString())).toEqual({ alg: "HS256", typ: "JWT" });
    const claims = JSON.parse(Buffer.from(payload, "base64url").toString());
    expect(claims).toEqual({ sub: user.id.toString(), role, iat: expect.any(Number), exp: expect.any(Number) });
    expect(claims.exp - claims.iat).toBe(900);
    expect(signature).toBe(createHmac("sha256", key).update(`${header}.${payload}`).digest("base64url"));
  });

  it("rejeita e-mail não cadastrado", async () => {
    await expect(useCase.execute({ email, password })).rejects.toMatchObject(invalidCredentials);
  });

  it("rejeita senha incorreta", async () => {
    await addUser(UserRole.STUDENT);

    await expect(useCase.execute({ email, password: "incorreta" })).rejects.toMatchObject(invalidCredentials);
  });

  it("rejeita usuário inativo mesmo com a senha correta", async () => {
    const user = await addUser(UserRole.STUDENT);
    user.deactivate(new Date());
    await users.save(user);

    await expect(useCase.execute({ email, password })).rejects.toMatchObject(invalidCredentials);
  });
});

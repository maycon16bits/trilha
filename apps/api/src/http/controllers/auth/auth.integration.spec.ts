import { AuthController } from "./auth.controller";
import { createHmac, randomBytes } from "node:crypto";
import request from "supertest";
import { createApp } from "../../../app";
import { AuthenticateUserUseCase } from "../../../application/identity/auth/authenticate-user.use-case";
import { User } from "../../../domain/identity/entities/user.entity";
import { UserRole } from "../../../domain/identity/enums";
import { createPrismaClient } from "../../../infrastructure/database/prisma";
import { PrismaUserRepository } from "../../../infrastructure/database/repositories/prisma-user.repository";
import { CryptoService } from "../../../infrastructure/security/crypto.service";
import { JwtAccessTokenService } from "../../../infrastructure/security/jwt-access-token.service";

describe("POST /auth/login", () => {
  const credentials = { email: "usuario@example.com", password: "Senha-segura-123" };
  const key = randomBytes(32);
  const crypto = new CryptoService();
  const tokens = new JwtAccessTokenService(key);
  let prisma: ReturnType<typeof createPrismaClient>;
  let users: PrismaUserRepository;
  let app: ReturnType<typeof createApp>;
  let passwordHash: string;

  beforeAll(async () => {
    const databaseUrl = process.env.TEST_DATABASE_URL;
    if (!databaseUrl) {
      throw new Error("TEST_DATABASE_URL não foi configurada pelo setup de testes SQL");
    }

    prisma = createPrismaClient(databaseUrl);
    users = new PrismaUserRepository(prisma);
    app = createApp({
      prisma,
      controllers: [AuthController],
      accessTokenVerifier: tokens,
      services: [
        {
          id: AuthenticateUserUseCase,
          value: new AuthenticateUserUseCase(users, crypto, tokens),
        },
      ],
    });
    passwordHash = await crypto.hashPassword(credentials.password);
  });

  afterAll(async () => {
    await prisma?.$disconnect();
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
    const login = await request(app).post("/auth/login").send(credentials).expect(200);
    const authorization = "Bearer " + login.body.accessToken;
    await request(app).post("/auth/logout").set("Authorization", authorization).expect(204);
    await request(app).post("/auth/logout").set("Authorization", authorization).expect(401);
  });

  it("retorna um JWT assinado com o ID e a role persistidos", async () => {
    const user = await addUser(UserRole.COORDINATOR);
    const response = await request(app)
      .post("/auth/login")
      .send({ ...credentials, email: ` ${credentials.email.toUpperCase()} ` })
      .expect(200)
      .expect("Cache-Control", "no-store");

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

  it("retorna o mesmo 401 para senha incorreta, e-mail desconhecido e conta inativa", async () => {
    const user = await addUser();
    const wrongPassword = await request(app)
      .post("/auth/login")
      .send({ ...credentials, password: "incorreta" })
      .expect(401);
    const unknownEmail = await request(app)
      .post("/auth/login")
      .send({ ...credentials, email: "desconhecido@example.com" })
      .expect(401);

    user.deactivate(new Date());
    await users.save(user);
    const inactive = await request(app).post("/auth/login").send(credentials).expect(401);

    expect(wrongPassword.body).toEqual({ error: { code: "INVALID_CREDENTIALS", message: "Credenciais inválidas" } });
    expect(unknownEmail.body).toEqual(wrongPassword.body);
    expect(inactive.body).toEqual(wrongPassword.body);
  });

  it.each([
    ["e-mail inválido", { ...credentials, email: "inválido" }],
    ["senha ausente", { email: credentials.email }],
    ["role fornecida no corpo", { ...credentials, role: UserRole.COORDINATOR }],
  ])("retorna 400 para %s", async (_case, body) => {
    const response = await request(app).post("/auth/login").send(body).expect(400);

    expect(response.body).toMatchObject({ error: { code: "VALIDATION_ERROR" } });
  });
});

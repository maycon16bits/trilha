import { getFromContainer } from "routing-controllers";
import request from "supertest";
import { createApp } from "./app";
import { AuthenticateUserUseCase } from "./application/identity/auth/authenticate-user.use-case";
import { AuthController } from "./http/controllers/auth/auth.controller";

describe("GET /health", () => {
  const queryRaw = jest.fn();
  const app = createApp({ prisma: { $queryRaw: queryRaw } as never });

  it("retorna 200 quando o banco responde", async () => {
    queryRaw.mockResolvedValue([{ "?column?": 1 }]);

    const res = await request(app).get("/health");

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: "ok", database: "up" });
  });

  it("retorna 503 quando o banco falha", async () => {
    queryRaw.mockRejectedValue(new Error("db down"));

    const res = await request(app).get("/health");

    expect(res.status).toBe(503);
    expect(res.body).toEqual({ status: "error", database: "down" });
  });
});

it("resolves controller dependencies from the app handling the request", async () => {
  const prisma = { $queryRaw: jest.fn() };
  const firstApp = createApp({
    prisma,
    services: [
      { id: AuthenticateUserUseCase, value: { execute: jest.fn().mockResolvedValue({ accessToken: "first" }) } },
    ],
  });
  const secondApp = createApp({
    prisma,
    services: [
      { id: AuthenticateUserUseCase, value: { execute: jest.fn().mockResolvedValue({ accessToken: "second" }) } },
    ],
  });
  const credentials = { email: "aluno@example.com", password: "password" };

  const firstController = getFromContainer(AuthController, { request: { app: firstApp }, response: {} });
  const secondController = getFromContainer(AuthController, { request: { app: secondApp }, response: {} });

  await expect(firstController.login(credentials)).resolves.toEqual({ accessToken: "first" });
  await expect(secondController.login(credentials)).resolves.toEqual({ accessToken: "second" });
});

import {
  CreateStudentInvitationUseCase,
  AcceptStudentInvitationUseCase,
  GetStudentInvitationContactsUseCase,
  ViewStudentInvitationUseCase,
  ReissueStudentInvitationUseCase,
  RevokeStudentInvitationUseCase,
} from "../../../application/identity/student";
import { InvitationsController } from "./invitations.controller";
import { randomBytes } from "node:crypto";
import request from "supertest";
import { createApp } from "../../../app";

import { UserRole } from "../../../domain/identity/enums";
import { JwtAccessTokenService } from "../../../infrastructure/security/jwt-access-token.service";

describe("POST /invitations", () => {
  const tokens = new JwtAccessTokenService(randomBytes(32));
  const execute = jest.fn();
  const app = createApp({
    prisma: { $queryRaw: jest.fn() },
    accessTokenVerifier: tokens,
    controllers: [InvitationsController],
    services: [
      { id: ViewStudentInvitationUseCase, value: null },
      { id: ReissueStudentInvitationUseCase, value: null },
      { id: RevokeStudentInvitationUseCase, value: null },
      { id: GetStudentInvitationContactsUseCase, value: null },
      { id: CreateStudentInvitationUseCase, value: { execute } },
      { id: AcceptStudentInvitationUseCase, value: null },
    ],
  });
  const body = { email: "aluno@exemplo.com", phone: "81988888888" };

  beforeEach(() => {
    jest.resetAllMocks();
  });

  it("creates an invitation using the authenticated coordinator", async () => {
    const token = tokens.sign({ sub: "coordinator-id", role: UserRole.COORDINATOR });
    const expiresAt = new Date("2026-12-14T12:00:00.000Z");
    execute.mockResolvedValue({ invitationId: "invitation-id", token: "raw-token", expiresAt });

    const response = await request(app).post("/invitations").auth(token, { type: "bearer" }).send(body);

    expect(response.status).toBe(201);
    expect(response.headers["cache-control"]).toBe("no-store");
    expect(response.body).toEqual({
      invitationId: "invitation-id",
      token: "raw-token",
      expiresAt: expiresAt.toISOString(),
    });
    expect(execute).toHaveBeenCalledWith({ coordinatorId: "coordinator-id", ...body });
  });

  it("rejects requests without an authenticated user", async () => {
    const response = await request(app).post("/invitations").send(body);

    expect(response.status).toBe(401);
    expect(execute).not.toHaveBeenCalled();
  });

  it("rejects an actor id supplied in the request body", async () => {
    const token = tokens.sign({ sub: "authenticated-user-id", role: UserRole.COORDINATOR });

    const response = await request(app)
      .post("/invitations")
      .auth(token, { type: "bearer" })
      .send({ ...body, coordinatorId: "another-user-id" });

    expect(response.status).toBe(400);
    expect(execute).not.toHaveBeenCalled();
  });
});

import { randomBytes } from "node:crypto";
import request from "supertest";
import { createPrismaApp } from "../create-prisma-app";
import { UserRole, UserStatus } from "../domain/identity/enums";
import { InvitationTokenCipherService } from "../infrastructure/security/invitation-token-cipher.service";
import { JwtAccessTokenService } from "../infrastructure/security/jwt-access-token.service";
import { classGroupDatabaseFixture } from "./class-group-database-fixture";

export function createClassGroupsTestApp() {
  const fixture = classGroupDatabaseFixture();
  const tokens = new JwtAccessTokenService(randomBytes(32));
  const cipher = new InvitationTokenCipherService("test", new Map([["test", randomBytes(32)]]));
  const app = createPrismaApp(fixture.prisma, tokens, cipher);

  async function tokenFor(role: UserRole, status = UserStatus.ACTIVE) {
    const user = await fixture.actor(role, status);
    return tokens.sign({ sub: user.id, role });
  }

  async function coordinator() {
    const jwt = await tokenFor(UserRole.COORDINATOR);
    return {
      create: () => request(app).post("/class-groups").auth(jwt, { type: "bearer" }),
      list: () => request(app).get("/class-groups").auth(jwt, { type: "bearer" }),
      view: (id: string) => request(app).get("/class-groups/" + id).auth(jwt, { type: "bearer" }),
    };
  }

  return { ...fixture, app, tokenFor, coordinator };
}

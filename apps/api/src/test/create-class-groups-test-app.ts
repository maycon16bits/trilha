import { UserRole, UserStatus } from "../domain/identity/enums";
import { classGroupDatabaseFixture } from "./class-group-database-fixture";
import { bearerHeaders } from "./make-request";
import { tokens } from "./integration-api";

export function createClassGroupsTestApp() {
  const fixture = classGroupDatabaseFixture();

  async function tokenFor(role: UserRole, status = UserStatus.ACTIVE) {
    const user = await fixture.actor(role, status);
    return tokens.sign({ sub: user.id, role });
  }

  async function coordinator() {
    const jwt = await tokenFor(UserRole.COORDINATOR);
    return {
      create: () => ({ method: "post", path: "/class-groups", headers: bearerHeaders(jwt) }) as const,
      list: () => ({ method: "get", path: "/class-groups", headers: bearerHeaders(jwt) }) as const,
      view: (id: string) => ({ method: "get", path: "/class-groups/" + id, headers: bearerHeaders(jwt) }) as const,
    };
  }

  return { ...fixture, tokenFor, coordinator };
}

import { randomUUID } from "node:crypto";
import { UserRole, UserStatus } from "../domain/identity/enums";
import { bearerHeaders } from "./make-request";
import { prisma, tokens } from "./integration-api";

export function createSubjectsTestApp() {
  let jwt: string;

  async function actor(role: UserRole, status = UserStatus.ACTIVE) {
    const user = await prisma.user.create({
      data: {
        name: "Test User",
        email: randomUUID() + "@example.com",
        phone: "81999999999",
        passwordHash: "unused",
        role,
        status,
      },
    });
    return tokens.sign({ sub: user.id, role });
  }

  beforeEach(async () => {
    jwt = await actor(UserRole.COORDINATOR);
  });

  return {
    prisma,
    actor,
    seed: (name = "Matemática", allowsEssay = false) => prisma.subject.create({ data: { name, allowsEssay } }),
    post: () => ({ method: "post", path: "/subjects", headers: bearerHeaders(jwt) }) as const,
    get: () => ({ method: "get", path: "/subjects", headers: bearerHeaders(jwt) }) as const,
    patch: (id: string) => ({ method: "patch", path: "/subjects/" + id, headers: bearerHeaders(jwt) }) as const,
    delete: (id: string) => ({ method: "delete", path: "/subjects/" + id, headers: bearerHeaders(jwt) }) as const,
  };
}

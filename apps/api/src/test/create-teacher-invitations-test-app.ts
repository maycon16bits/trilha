import { randomUUID } from "node:crypto";
import { UserRole, UserStatus } from "../domain/identity/enums";
import { bearerHeaders, expectResponse, type IssuedInvitation } from "./make-request";
import { cipher, crypto, prisma, tokens } from "./integration-api";

export const teacherRoute = "/teacher-invitations";
export const contacts = { email: "teacher@example.com", phone: "81988888888" };

export function createTeacherInvitationsTestApp() {
  let coordinator: Awaited<ReturnType<typeof actor>>;

  async function actor(role = UserRole.COORDINATOR, status = UserStatus.ACTIVE, withProfile = true) {
    const user = await prisma.user.create({
      data: {
        name: "Test User",
        email: `${randomUUID()}@example.com`,
        phone: "81999999999",
        passwordHash: "unused",
        role,
        status,
        ...(withProfile && role !== UserRole.STUDENT && { staffProfile: { create: {} } }),
      },
    });
    return { id: user.id, email: user.email, jwt: tokens.sign({ sub: user.id, role }) };
  }

  beforeEach(async () => {
    coordinator = await actor();
  });

  function get(path: string) {
    return { method: "get", path, headers: bearerHeaders(coordinator.jwt) } as const;
  }

  function post(path: string) {
    return { method: "post", path, headers: bearerHeaders(coordinator.jwt) } as const;
  }

  function lookup(token: string) {
    return { method: "post", path: teacherRoute + "/contacts", body: { token } } as const;
  }

  async function issue(email = contacts.email, route = teacherRoute) {
    const { body } = await expectResponse<IssuedInvitation>({ ...post(route), body: { ...contacts, email } }, 201);
    const { invitationId: id, token, expiresAt } = body;
    return { id, token, expiresAt, path: route + "/" + id };
  }

  async function seed(state: "legacy" | "expired" | "used" | "revoked") {
    const invitation = await issue();
    const where = { id: invitation.id };
    if (state === "revoked") {
      await expectResponse(post(invitation.path + "/revoke"), 200);
    } else if (state === "expired") {
      const now = Date.now();
      await prisma.invitation.update({
        where,
        data: { createdAt: new Date(now - 120_000), expiresAt: new Date(now - 60_000) },
      });
    } else if (state === "used") {
      const user = await prisma.user.create({
        data: {
          ...contacts,
          name: "Test Teacher",
          passwordHash: "unused",
          role: UserRole.TEACHER,
          staffProfile: { create: {} },
        },
      });
      await prisma.invitation.update({
        where,
        data: { usedAt: new Date(), encryptedToken: null, userId: user.id },
      });
    } else {
      await prisma.invitation.update({ where, data: { encryptedToken: null } });
    }
    return invitation;
  }

  return {
    prisma,
    get tokens() {
      return tokens;
    },
    crypto,
    cipher,
    actor,
    get,
    post,
    lookup,
    issue,
    seed,
    get coordinator() {
      return coordinator;
    },
  };
}

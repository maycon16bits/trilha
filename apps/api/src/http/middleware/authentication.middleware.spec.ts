import { randomBytes } from "node:crypto";
import type { Response } from "express";
import { UnauthorizedError } from "../../domain/errors/unauthorized.error";
import { UserRole } from "../../domain/identity/enums";
import { JwtAccessTokenService } from "../../infrastructure/security/jwt-access-token.service";
import {
  ACCESS_TOKEN_VERIFIER,
  AuthenticationMiddleware,
  type AuthenticatedRequest,
} from "./authentication.middleware";

describe("AuthenticationMiddleware", () => {
  const tokens = new JwtAccessTokenService(randomBytes(32));
  const sub = "user-id";

  function authenticate(authorization?: string, roles?: UserRole[]) {
    const request = {
      headers: { authorization },
      app: { locals: { [ACCESS_TOKEN_VERIFIER]: tokens } },
    } as unknown as AuthenticatedRequest;
    const next = jest.fn();
    new AuthenticationMiddleware(roles).use(request, {} as Response, next);

    return { request, next };
  }

  it.each(Object.values(UserRole))("allows %s when the route has no role restrictions", (role) => {
    const { request, next } = authenticate(`Bearer ${tokens.sign({ sub, role })}`);

    expect(next).toHaveBeenCalledWith();
    expect(request.authenticatedUser).toEqual({ id: sub, role });
  });

  it.each([UserRole.TEACHER, UserRole.COORDINATOR])("allows %s when the role is on the allowed list", (role) => {
    const { next } = authenticate(`Bearer ${tokens.sign({ sub, role })}`, [UserRole.TEACHER, UserRole.COORDINATOR]);

    expect(next).toHaveBeenCalledWith();
  });

  it("returns 403 when a teacher accesses a coordinator-only route", () => {
    const { request, next } = authenticate(`Bearer ${tokens.sign({ sub, role: UserRole.TEACHER })}`, [
      UserRole.COORDINATOR,
    ]);

    expect(next).toHaveBeenCalledWith(expect.objectContaining({ httpCode: 403 }));
    expect(request.authenticatedUser).toBeUndefined();
  });

  it.each([undefined, "Basic dXNlcg==", "Bearer", "Bearer malformado"])(
    "returns 401 for a missing or invalid Authorization header (case %#)",
    (header) => {
      const { next } = authenticate(header);

      expect(next).toHaveBeenCalledWith(expect.any(UnauthorizedError));
    },
  );

  it("returns 401 for a token signed with a different key", () => {
    const otherTokens = new JwtAccessTokenService(randomBytes(32));
    const { next } = authenticate(`Bearer ${otherTokens.sign({ sub, role: UserRole.COORDINATOR })}`);

    expect(next).toHaveBeenCalledWith(expect.any(UnauthorizedError));
  });

  it("revokes only the selected session, even for logins in the same second", () => {
    const identity = { sub, role: UserRole.COORDINATOR };
    const first = tokens.sign(identity);
    const second = tokens.sign(identity);
    const { request } = authenticate("Bearer " + first);
    request.revokeSession!();
    expect(tokens.verify(first)).toBeNull();
    expect(tokens.verify(second)).toEqual(identity);
  });

  it("returns 401 for an expired token", () => {
    const clock = jest.spyOn(Date, "now").mockReturnValue(0);
    const token = tokens.sign({ sub, role: UserRole.STUDENT });

    try {
      clock.mockReturnValue(15 * 60 * 1000);
      expect(authenticate(`Bearer ${token}`).next).toHaveBeenCalledWith(expect.any(UnauthorizedError));
    } finally {
      clock.mockRestore();
    }
  });

  it("returns 401 for a token with an unknown role", () => {
    const token = tokens.sign({ sub, role: "ADMIN" as UserRole });

    expect(authenticate(`Bearer ${token}`).next).toHaveBeenCalledWith(expect.any(UnauthorizedError));
  });
});

import type { NextFunction, Request, Response } from "express";
import { ForbiddenError, UseBefore, type ExpressMiddlewareInterface } from "routing-controllers";
import { Service } from "typedi";
import { UnauthorizedError } from "../../domain/errors/unauthorized.error";
import type { UserRole } from "../../domain/identity/enums";
import type { JwtAccessTokenService } from "../../infrastructure/security/jwt-access-token.service";

export type AuthenticatedUser = { id: string; role: UserRole };
export type AuthenticatedRequest = Request & { authenticatedUser?: AuthenticatedUser; revokeSession?: () => void };
export type AccessTokenVerifier = Pick<JwtAccessTokenService, "verify" | "revoke">;

export const ACCESS_TOKEN_VERIFIER = "accessTokenVerifier";

export class AuthenticationMiddleware implements ExpressMiddlewareInterface {
  constructor(private readonly allowedRoles: readonly UserRole[] = []) {}

  use(request: AuthenticatedRequest, _response: Response, next: NextFunction): void {
    const token = /^Bearer +([^\s]+)$/i.exec(request.headers.authorization ?? "")?.[1];
    const verifier: AccessTokenVerifier | undefined = request.app.locals[ACCESS_TOKEN_VERIFIER];
    const identity = token && verifier?.verify(token);
    if (!identity || !token || !verifier) {
      next(new UnauthorizedError("Token de acesso ausente ou inválido"));
      return;
    }

    if (this.allowedRoles.length > 0 && !this.allowedRoles.includes(identity.role)) {
      next(new ForbiddenError("Seu perfil não tem acesso a esta rota"));
      return;
    }

    request.revokeSession = () => verifier.revoke(token);
    request.authenticatedUser = { id: identity.sub, role: identity.role };
    next();
  }
}

export function Authenticated(...roles: UserRole[]) {
  @Service()
  class RouteAuthenticationMiddleware extends AuthenticationMiddleware {
    constructor() {
      super(roles);
    }
  }

  return UseBefore(RouteAuthenticationMiddleware);
}

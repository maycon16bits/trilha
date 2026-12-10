import { Inject, Service } from "typedi";
import { USER_REPOSITORY, CRYPTO_SERVICE, ACCESS_TOKEN_SIGNER } from "../../tokens";
import { UnauthorizedError } from "../../../domain/errors/unauthorized.error";
import { UserStatus, type UserRole } from "../../../domain/identity/enums";
import type { UserRepository } from "../../../domain/identity/repositories/user.repository";
import { Email } from "../../../domain/identity/value-objects";

interface AuthenticateUserInput {
  email: string;
  password: string;
}

interface PasswordVerifier {
  verifyPassword(password: string, passwordHash: string): Promise<boolean>;
}

interface AccessTokenSigner {
  sign(payload: { sub: string; role: UserRole }): string;
}

@Service()
export class AuthenticateUserUseCase {
  constructor(
    @Inject(USER_REPOSITORY) private readonly users: UserRepository,
    @Inject(CRYPTO_SERVICE) private readonly passwords: PasswordVerifier,
    @Inject(ACCESS_TOKEN_SIGNER) private readonly tokens: AccessTokenSigner,
  ) {}

  async execute(input: AuthenticateUserInput): Promise<{ accessToken: string }> {
    const user = await this.users.findByEmail(Email.create(input.email));
    if (!user) {
      throw new UnauthorizedError("Credenciais inválidas", "INVALID_CREDENTIALS");
    }

    const verifiedPassword = await this.passwords.verifyPassword(input.password, user.passwordHash);

    if (!verifiedPassword || user.status !== UserStatus.ACTIVE) {
      throw new UnauthorizedError("Credenciais inválidas", "INVALID_CREDENTIALS");
    }

    return { accessToken: this.tokens.sign({ sub: user.id.toString(), role: user.role }) };
  }
}

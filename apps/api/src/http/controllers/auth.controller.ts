import { Body, Header, HttpCode, JsonController, Post } from "routing-controllers";
import { Inject, Service, Token } from "typedi";
import type { AuthenticateUserUseCase } from "../../application/identity/Auth/authenticate-user.use-case";
import { AuthenticateUserDto } from "../dtos/authenticate-user.dto";

type AuthenticateUser = Pick<AuthenticateUserUseCase, "execute">;

export const AUTHENTICATE_USER = new Token<AuthenticateUser>("AUTHENTICATE_USER");

@Service()
@JsonController("/auth")
export class AuthController {
  constructor(@Inject(AUTHENTICATE_USER) private readonly authenticateUser: AuthenticateUser) {}

  @Post("/login")
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  login(@Body({ required: true }) body: AuthenticateUserDto) {
    return this.authenticateUser.execute({ email: body.email, password: body.password });
  }
}

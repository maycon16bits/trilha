import { Body, Header, HttpCode, JsonController, OnUndefined, Post, Req } from "routing-controllers";
import { Authenticated, type AuthenticatedRequest } from "../../middleware/authentication.middleware";
import { Service } from "typedi";
import { AuthenticateUserUseCase } from "../../../application/identity/auth/authenticate-user.use-case";
import { AuthenticateUserDto } from "../../dtos/authenticate-user.dto";

@Service()
@JsonController("/auth")
export class AuthController {
  constructor(private readonly authenticateUser: AuthenticateUserUseCase) {}

  @Post("/logout")
  @Authenticated()
  @Header("Cache-Control", "no-store")
  @OnUndefined(204)
  logout(@Req() request: AuthenticatedRequest) {
    request.revokeSession!();
  }

  @Post("/login")
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  login(@Body({ required: true }) body: AuthenticateUserDto) {
    return this.authenticateUser.execute({ email: body.email, password: body.password });
  }
}

import { Body, Header, HttpCode, JsonController, Post } from "routing-controllers";
import { Service } from "typedi";
import { AuthenticateUserUseCase } from "../../application/identity/Auth/authenticate-user.use-case";
import { AuthenticateUserDto } from "../dtos/authenticate-user.dto";

@Service()
@JsonController("/auth")
export class AuthController {
  constructor(private readonly authenticateUser: AuthenticateUserUseCase) {}

  @Post("/login")
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  login(@Body({ required: true }) body: AuthenticateUserDto) {
    return this.authenticateUser.execute({ email: body.email, password: body.password });
  }
}

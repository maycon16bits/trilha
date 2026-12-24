import { IsEmail, IsNotEmpty, IsString } from "class-validator";

export class CreateInvitationDto {
  @IsString()
  @IsNotEmpty()
  @IsEmail()
  email!: string;

  @IsString()
  @IsNotEmpty()
  phone!: string;
}

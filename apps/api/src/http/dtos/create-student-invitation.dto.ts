import { IsEmail, IsNotEmpty, IsString } from "class-validator";

export class CreateStudentInvitationDto {
  @IsString()
  @IsNotEmpty()
  @IsEmail()
  email!: string;

  @IsString()
  @IsNotEmpty()
  phone!: string;
}

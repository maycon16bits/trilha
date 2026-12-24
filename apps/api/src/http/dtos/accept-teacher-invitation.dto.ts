import { IsNotEmpty, IsString, Matches, MaxLength } from "class-validator";

export class AcceptTeacherInvitationDto {
  @IsString()
  @Matches(/^\S+$/)
  token!: string;

  @IsString()
  @Matches(/\S/)
  @MaxLength(150)
  name!: string;

  @IsString()
  @IsNotEmpty()
  password!: string;
}

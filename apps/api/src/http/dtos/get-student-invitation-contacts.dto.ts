import { IsString, Matches } from "class-validator";

export class GetStudentInvitationContactsDto {
  @IsString()
  @Matches(/^\S+$/)
  token!: string;
}

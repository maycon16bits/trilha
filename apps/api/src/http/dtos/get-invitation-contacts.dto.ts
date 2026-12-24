import { IsString, Matches } from "class-validator";

export class GetInvitationContactsDto {
  @IsString()
  @Matches(/^\S+$/)
  token!: string;
}

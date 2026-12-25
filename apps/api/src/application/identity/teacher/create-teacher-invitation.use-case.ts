import { Service } from "typedi";
import { UserRole } from "../../../domain/identity/enums";
import { type CreateInvitationInput, InvitationIssuer } from "../invitations/invitation-issuer";

@Service()
export class CreateTeacherInvitationUseCase {
  constructor(private readonly issuer: InvitationIssuer) {}

  execute(input: CreateInvitationInput) {
    return this.issuer.create(input, UserRole.TEACHER);
  }
}

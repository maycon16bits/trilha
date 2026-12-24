import { Service } from "typedi";
import { UserRole } from "../../../domain/identity/enums";
import { type CreateInvitationInput, InvitationIssuer } from "../Invitations/invitation-issuer";

@Service()
export class CreateStudentInvitationUseCase {
  constructor(private readonly issuer: InvitationIssuer) {}

  execute(input: CreateInvitationInput) {
    return this.issuer.create(input, UserRole.STUDENT);
  }
}

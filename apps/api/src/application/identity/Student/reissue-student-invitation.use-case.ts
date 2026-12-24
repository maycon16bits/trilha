import { Service } from "typedi";
import { UserRole } from "../../../domain/identity/enums";
import type { InvitationAccessInput } from "../Invitations/invitation-access";
import { InvitationIssuer } from "../Invitations/invitation-issuer";

@Service()
export class ReissueStudentInvitationUseCase {
  constructor(private readonly issuer: InvitationIssuer) {}

  execute(input: InvitationAccessInput) {
    return this.issuer.reissue(input, UserRole.STUDENT);
  }
}

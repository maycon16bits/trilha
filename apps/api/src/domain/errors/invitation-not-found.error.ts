import { BaseError } from "./base.error";

export class InvitationNotFoundError extends BaseError {
  constructor() {
    super("Convite não encontrado", 404, "INVITATION_NOT_FOUND");
  }
}

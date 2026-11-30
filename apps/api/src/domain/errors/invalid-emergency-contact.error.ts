import { BaseError } from "./base.error";

export class InvalidEmergencyContactError extends BaseError {
  constructor(
    message = "Contato de Emergencia inválido inválido",
    code = "INVALID_EMERGENCY_CONTACT",
    details?: unknown,
  ) {
    super(message, 400, code, details);
  }
}

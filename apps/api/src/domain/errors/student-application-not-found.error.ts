import { BaseError } from "./base.error";

export class StudentApplicationNotFoundError extends BaseError {
  constructor() {
    super("Candidatura do aluno não encontrada", 404, "STUDENT_APPLICATION_NOT_FOUND");
  }
}

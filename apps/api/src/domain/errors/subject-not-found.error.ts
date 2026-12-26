import { BaseError } from "./base.error";

export class SubjectNotFoundError extends BaseError {
  constructor() {
    super("Disciplina não encontrada", 404, "SUBJECT_NOT_FOUND");
  }
}

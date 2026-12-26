import { ConflictError } from "./conflict.error";

export class SubjectAlreadyExistsError extends ConflictError {
  constructor() {
    super("Já existe uma disciplina com esse nome", "SUBJECT_ALREADY_EXISTS");
  }
}

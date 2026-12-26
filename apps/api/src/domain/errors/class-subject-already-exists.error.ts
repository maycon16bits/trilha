import { ConflictError } from "./conflict.error";

export class ClassSubjectAlreadyExistsError extends ConflictError {
  constructor() {
    super("A disciplina já pertence à grade desta turma", "CLASS_SUBJECT_ALREADY_EXISTS");
  }
}

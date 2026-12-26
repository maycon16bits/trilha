import { ConflictError } from "./conflict.error";

export class SubjectInactiveError extends ConflictError {
  constructor() {
    super("A disciplina está inativa", "SUBJECT_INACTIVE");
  }
}

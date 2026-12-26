import { ConflictError } from "./conflict.error";

export class SubjectInUseError extends ConflictError {
  constructor() {
    super("A disciplina está em uso. Você pode editar os dados, mas não removê-la", "SUBJECT_IN_USE");
  }
}

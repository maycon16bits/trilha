import { ConflictError } from "./conflict.error";

export class TeacherUnavailableError extends ConflictError {
  constructor() {
    super("A conta indicada deve ser de um professor ativo", "TEACHER_UNAVAILABLE");
  }
}

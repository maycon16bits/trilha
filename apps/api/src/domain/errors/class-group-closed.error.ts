import { ConflictError } from "./conflict.error";

export class ClassGroupClosedError extends ConflictError {
  constructor() {
    super("A turma está encerrada e permite apenas consultas", "CLASS_GROUP_CLOSED");
  }
}

import { BaseError } from "./base.error";

export class ClassSubjectNotFoundError extends BaseError {
  constructor() {
    super("Vínculo de disciplina não encontrado nesta turma", 404, "CLASS_SUBJECT_NOT_FOUND");
  }
}

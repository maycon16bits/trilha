import { BaseError } from "./base.error";

export class ClassGroupNotFoundError extends BaseError {
  constructor() {
    super("Turma não encontrada", 404, "CLASS_GROUP_NOT_FOUND");
  }
}

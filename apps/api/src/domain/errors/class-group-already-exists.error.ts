import { ConflictError } from "./conflict.error";

export class ClassGroupAlreadyExistsError extends ConflictError {
  constructor(schoolYear: number) {
    super(`Já existe uma turma para o ano letivo de ${schoolYear}`, "CLASS_GROUP_ALREADY_EXISTS");
  }
}

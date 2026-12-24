import { BaseError } from "./base.error";

export class TeacherProfileNotFoundError extends BaseError {
  constructor() {
    super("Perfil docente não encontrado", 404, "TEACHER_PROFILE_NOT_FOUND");
  }
}

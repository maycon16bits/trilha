import { Inject, Service } from "typedi";
import { USER_REPOSITORY, STUDENT_REPOSITORY } from "../../tokens";
import { InvalidStudentError } from "../../../domain/errors/invalid-student.error";
import { StudentApplicationNotFoundError } from "../../../domain/errors/student-application-not-found.error";
import { UnauthorizedError } from "../../../domain/errors/unauthorized.error";
import { UserRole, UserStatus } from "../../../domain/identity/enums";
import type { StudentRepository, UserRepository } from "../../../domain/identity/repositories";
import { UniqueEntityId } from "../../../domain/shared/unique-entity-id";

interface RejectStudentApplicationInput {
  coordinatorId: string;
  studentId: string;
  reason?: unknown;
}

@Service()
export class RejectStudentApplicationUseCase {
  constructor(
    @Inject(USER_REPOSITORY) private readonly users: Pick<UserRepository, "findById">,
    @Inject(STUDENT_REPOSITORY) private readonly students: Pick<StudentRepository, "findById" | "save">,
  ) {}

  async execute({ coordinatorId, studentId, reason }: RejectStudentApplicationInput) {
    const actorId = new UniqueEntityId(coordinatorId);
    const coordinator = await this.users.findById(actorId);
    if (coordinator?.role !== UserRole.COORDINATOR || coordinator.status !== UserStatus.ACTIVE) {
      throw new UnauthorizedError("Apenas coordenadores ativos podem rejeitar candidaturas");
    }

    const student = await this.students.findById(new UniqueEntityId(studentId));
    if (!student) {
      throw new StudentApplicationNotFoundError();
    }

    if (typeof reason !== "string") {
      throw new InvalidStudentError("O motivo da rejeição é obrigatório e deve ser um texto");
    }

    student.reject(actorId, reason, new Date());
    await this.students.save(student);

    return { studentId: student.id.toString(), approvalStatus: student.approvalStatus };
  }
}

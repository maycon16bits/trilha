import { Inject, Service } from "typedi";
import { USER_REPOSITORY, STUDENT_REPOSITORY, STUDENT_APPLICATION_CORRECTION_REPOSITORY } from "../../tokens";
import type { StudentApplicationCorrectionDetailsReader } from "./student-application-correction";
import { StudentApplicationNotFoundError } from "../../../domain/errors/student-application-not-found.error";
import { UnauthorizedError } from "../../../domain/errors/unauthorized.error";
import { UserRole, UserStatus } from "../../../domain/identity/enums";
import type { StudentRepository, UserRepository } from "../../../domain/identity/repositories";
import { UniqueEntityId } from "../../../domain/shared/unique-entity-id";

interface ViewStudentApplicationInput {
  coordinatorId: string;
  studentId: string;
}

@Service()
export class ViewStudentApplicationUseCase {
  constructor(
    @Inject(USER_REPOSITORY) private readonly users: Pick<UserRepository, "findById">,
    @Inject(STUDENT_REPOSITORY) private readonly students: Pick<StudentRepository, "findById">,
    @Inject(STUDENT_APPLICATION_CORRECTION_REPOSITORY)
    private readonly corrections: StudentApplicationCorrectionDetailsReader,
  ) {}

  async execute({ coordinatorId, studentId }: ViewStudentApplicationInput) {
    const coordinator = await this.users.findById(new UniqueEntityId(coordinatorId));
    if (coordinator?.role !== UserRole.COORDINATOR || coordinator.status !== UserStatus.ACTIVE) {
      throw new UnauthorizedError("Apenas coordenadores ativos podem visualizar candidaturas");
    }

    const id = new UniqueEntityId(studentId);
    const user = await this.users.findById(id);
    if (user?.role !== UserRole.STUDENT) {
      throw new StudentApplicationNotFoundError();
    }

    const student = await this.students.findById(id);
    if (!student) {
      throw new StudentApplicationNotFoundError();
    }

    const latest = await this.corrections.findLatestByStudentId(id.toString());
    return {
      user: user.toJSON(),
      student: student.toJSON(),
      correction: latest && {
        fields: latest.fields,
        reason: latest.reason,
        requestedAt: latest.createdAt,
        expiresAt: latest.expiresAt,
        completedAt: latest.completedAt,
      },
    };
  }
}

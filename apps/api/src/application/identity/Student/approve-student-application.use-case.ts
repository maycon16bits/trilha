import { Inject, Service } from "typedi";
import { USER_REPOSITORY, STUDENT_REPOSITORY } from "../../tokens";
import { StudentApplicationNotFoundError } from "../../../domain/errors/student-application-not-found.error";
import { UnauthorizedError } from "../../../domain/errors/unauthorized.error";
import { UserRole, UserStatus } from "../../../domain/identity/enums";
import type { StudentRepository, UserRepository } from "../../../domain/identity/repositories";
import { UniqueEntityId } from "../../../domain/shared/unique-entity-id";

interface ApproveStudentApplicationInput {
  coordinatorId: string;
  studentId: string;
}

@Service()
export class ApproveStudentApplicationUseCase {
  constructor(
    @Inject(USER_REPOSITORY) private readonly users: Pick<UserRepository, "findById">,
    @Inject(STUDENT_REPOSITORY) private readonly students: Pick<StudentRepository, "findById" | "save">,
  ) {}

  async execute({ coordinatorId, studentId }: ApproveStudentApplicationInput) {
    const actorId = new UniqueEntityId(coordinatorId);
    const coordinator = await this.users.findById(actorId);
    if (coordinator?.role !== UserRole.COORDINATOR || coordinator.status !== UserStatus.ACTIVE) {
      throw new UnauthorizedError("Apenas coordenadores ativos podem aprovar candidaturas");
    }

    const student = await this.students.findById(new UniqueEntityId(studentId));
    if (!student) {
      throw new StudentApplicationNotFoundError();
    }

    student.approve(actorId, new Date());
    await this.students.save(student);

    return { studentId: student.id.toString(), approvalStatus: student.approvalStatus };
  }
}

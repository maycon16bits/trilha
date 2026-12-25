import { Inject, Service } from "typedi";
import { STUDENT_APPLICATION_CORRECTION_REPOSITORY, STUDENT_REPOSITORY, USER_REPOSITORY } from "../../tokens";
import { StudentApplicationNotFoundError } from "../../../domain/errors/student-application-not-found.error";
import { UnauthorizedError } from "../../../domain/errors/unauthorized.error";
import { UserRole, UserStatus } from "../../../domain/identity/enums";
import type { StudentRepository, UserRepository } from "../../../domain/identity/repositories";
import { UniqueEntityId } from "../../../domain/shared/unique-entity-id";
import {
  getStudentApplicationDisplayStatus,
  type StudentApplicationCorrectionDetailsReader,
} from "./student-application-correction";

@Service()
export class ViewMyStudentApplicationUseCase {
  constructor(
    @Inject(USER_REPOSITORY) private readonly users: Pick<UserRepository, "findById">,
    @Inject(STUDENT_REPOSITORY) private readonly students: Pick<StudentRepository, "findById">,
    @Inject(STUDENT_APPLICATION_CORRECTION_REPOSITORY)
    private readonly corrections: StudentApplicationCorrectionDetailsReader,
  ) {}

  async execute({ userId }: { userId: string }) {
    const id = new UniqueEntityId(userId);
    const user = await this.users.findById(id);
    if (user?.role !== UserRole.STUDENT || user.status !== UserStatus.ACTIVE) {
      throw new UnauthorizedError("Apenas alunos com conta ativa podem consultar a própria candidatura");
    }

    const student = await this.students.findById(id);
    if (!student) throw new StudentApplicationNotFoundError();

    const latest = await this.corrections.findLatestByStudentId(id.toString());
    return {
      approvalStatus: student.approvalStatus,
      status: getStudentApplicationDisplayStatus(student.approvalStatus, latest, new Date()),
      rejectionReason: student.rejectionReason,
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

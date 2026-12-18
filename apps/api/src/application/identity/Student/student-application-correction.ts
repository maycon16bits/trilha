import { UnauthorizedError } from "../../../domain/errors/unauthorized.error";
import { UniqueEntityId } from "../../../domain/shared/unique-entity-id";
import { BaseError } from "../../../domain/errors/base.error";
import { ApprovalStatus, UserRole, UserStatus } from "../../../domain/identity/enums";
import type { StudentRepository, UserRepository } from "../../../domain/identity/repositories";
import type { Student } from "../../../domain/identity/entities/student.entity";
import type {
  StudentApplicationCorrectionField,
  StudentApplicationCorrectionRequest,
} from "./request-student-application-correction.use-case";

export interface StoredStudentApplicationCorrection extends StudentApplicationCorrectionRequest {
  completedAt: Date | null;
}

export interface StudentApplicationCorrectionReader {
  findLatestOpenByStudentId(studentId: string): Promise<StoredStudentApplicationCorrection | null>;
}

export interface CompleteStudentApplicationCorrection {
  request: StoredStudentApplicationCorrection;
  student: Student;
  changedFields: ReadonlySet<StudentApplicationCorrectionField>;
  name?: string;
  now: Date;
}

export interface StudentApplicationCorrectionSummary {
  studentId: string;
  createdAt: Date;
  expiresAt: Date;
  completedAt: Date | null;
}

export interface StudentApplicationCorrectionSummaryReader {
  findLatestByStudentIds(ids: readonly string[]): Promise<StudentApplicationCorrectionSummary[]>;
}

export function getStudentApplicationDisplayStatus(
  approvalStatus: ApprovalStatus,
  correction: Pick<StudentApplicationCorrectionSummary, "completedAt" | "expiresAt"> | null | undefined,
  now: Date,
): ApprovalStatus | "CORRECTION_EXPIRED" {
  if (
    approvalStatus === ApprovalStatus.CORRECTION_REQUESTED &&
    correction &&
    !correction.completedAt &&
    correction.expiresAt <= now
  ) {
    return "CORRECTION_EXPIRED";
  }
  return approvalStatus;
}

export type StudentApplicationCorrectionDetails = Pick<
  StoredStudentApplicationCorrection,
  "fields" | "reason" | "createdAt" | "expiresAt" | "completedAt"
>;

export interface StudentApplicationCorrectionDetailsReader {
  findLatestByStudentId(studentId: string): Promise<StudentApplicationCorrectionDetails | null>;
}

export interface StudentApplicationCorrectionWriter {
  complete(input: CompleteStudentApplicationCorrection): Promise<boolean>;
}

export interface CorrectionAccess {
  users: Pick<UserRepository, "findById">;
  students: Pick<StudentRepository, "findById">;
  corrections: StudentApplicationCorrectionReader;
}

export class StudentApplicationCorrectionUnavailableError extends BaseError {
  constructor() {
    super("Solicitação de correção indisponível", 410, "STUDENT_APPLICATION_CORRECTION_UNAVAILABLE");
  }
}

export async function loadCorrection(access: CorrectionAccess, userId: string) {
  const id = new UniqueEntityId(userId);
  const user = await access.users.findById(id);
  if (user?.role !== UserRole.STUDENT || user.status !== UserStatus.ACTIVE) {
    throw new UnauthorizedError("Apenas alunos com conta ativa podem responder a correções");
  }

  const student = await access.students.findById(id);
  if (student?.approvalStatus !== ApprovalStatus.CORRECTION_REQUESTED) {
    throw new StudentApplicationCorrectionUnavailableError();
  }

  const request = await access.corrections.findLatestOpenByStudentId(id.toString());
  if (!request || !request.studentId.equals(id) || request.completedAt || request.expiresAt.getTime() <= Date.now()) {
    throw new StudentApplicationCorrectionUnavailableError();
  }

  return { request, user, student };
}

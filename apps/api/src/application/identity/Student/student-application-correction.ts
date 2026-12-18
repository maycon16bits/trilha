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
  findByTokenHash(tokenHash: string): Promise<StoredStudentApplicationCorrection | null>;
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
  tokens: { hashToken(token: string): string };
}

export class StudentApplicationCorrectionUnavailableError extends BaseError {
  constructor() {
    super("Link de correção inválido ou indisponível", 410, "STUDENT_APPLICATION_CORRECTION_UNAVAILABLE");
  }
}

export async function loadCorrection(access: CorrectionAccess, token: string) {
  if (typeof token !== "string" || token.trim().length === 0) throw new StudentApplicationCorrectionUnavailableError();

  const request = await access.corrections.findByTokenHash(access.tokens.hashToken(token));
  if (!request || request.completedAt || request.expiresAt.getTime() <= Date.now())
    throw new StudentApplicationCorrectionUnavailableError();

  const [user, student] = await Promise.all([
    access.users.findById(request.studentId),
    access.students.findById(request.studentId),
  ]);
  if (
    user?.role !== UserRole.STUDENT ||
    user.status !== UserStatus.ACTIVE ||
    student?.approvalStatus !== ApprovalStatus.CORRECTION_REQUESTED
  ) {
    throw new StudentApplicationCorrectionUnavailableError();
  }

  return { request, user, student };
}

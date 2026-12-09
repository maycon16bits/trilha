import { InvalidStatusTransitionError } from "../../../domain/errors/invalid-status-transition.error";
import { InvalidStudentError } from "../../../domain/errors/invalid-student.error";
import { StudentApplicationNotFoundError } from "../../../domain/errors/student-application-not-found.error";
import { UnauthorizedError } from "../../../domain/errors/unauthorized.error";
import { ApprovalStatus, UserRole, UserStatus } from "../../../domain/identity/enums";
import type { StudentRepository, UserRepository } from "../../../domain/identity/repositories";
import { UniqueEntityId } from "../../../domain/shared/unique-entity-id";

export const STUDENT_APPLICATION_CORRECTION_FIELDS = [
  "birthDate",
  "educationLevel",
  "schoolName",
  "schoolSituation",
  "schoolType",
  "emergencyContact.name",
  "emergencyContact.relationship",
  "emergencyContact.phone",
  "emergencyContact.isGuardian",
  "name",
] as const;

export type StudentApplicationCorrectionField = (typeof STUDENT_APPLICATION_CORRECTION_FIELDS)[number];

const correctableFields: ReadonlySet<unknown> = new Set(STUDENT_APPLICATION_CORRECTION_FIELDS);
const SEVEN_DAYS_IN_MS = 7 * 24 * 60 * 60 * 1000;

interface RequestStudentApplicationCorrectionInput {
  coordinatorId: string;
  studentId: string;
  fields: unknown;
}

export interface StudentApplicationCorrectionRequest {
  id: UniqueEntityId;
  studentId: UniqueEntityId;
  coordinatorId: UniqueEntityId;
  fields: readonly StudentApplicationCorrectionField[];
  tokenHash: string;
  createdAt: Date;
  expiresAt: Date;
}

export interface StudentApplicationCorrectionRequestRepository {
  createForPendingApplication(request: StudentApplicationCorrectionRequest): Promise<boolean>;
}

interface CorrectionTokenService {
  generateToken(): string;
  hashToken(token: string): string;
}

function isCorrectableField(field: unknown): field is StudentApplicationCorrectionField {
  return correctableFields.has(field);
}

export class RequestStudentApplicationCorrectionUseCase {
  constructor(
    private readonly users: Pick<UserRepository, "findById">,
    private readonly students: Pick<StudentRepository, "findById">,
    private readonly corrections: StudentApplicationCorrectionRequestRepository,
    private readonly tokens: CorrectionTokenService,
    private readonly validityInMs = SEVEN_DAYS_IN_MS,
  ) {}

  async execute({ coordinatorId, studentId, fields }: RequestStudentApplicationCorrectionInput) {
    const actorId = new UniqueEntityId(coordinatorId);
    const coordinator = await this.users.findById(actorId);
    if (coordinator?.role !== UserRole.COORDINATOR || coordinator.status !== UserStatus.ACTIVE) {
      throw new UnauthorizedError("Apenas coordenadores ativos podem solicitar correções");
    }

    const student = await this.students.findById(new UniqueEntityId(studentId));
    if (!student) {
      throw new StudentApplicationNotFoundError();
    }
    if (student.approvalStatus !== ApprovalStatus.PENDING) {
      throw new InvalidStatusTransitionError("A candidatura não está mais pendente");
    }

    if (!Array.isArray(fields) || fields.length === 0) {
      throw new InvalidStudentError("Selecione pelo menos um campo para correção");
    }

    const selectedFields = new Set<StudentApplicationCorrectionField>();
    for (const field of fields) {
      if (!isCorrectableField(field)) {
        throw new InvalidStudentError("A solicitação contém um campo que não pode ser corrigido");
      }
      selectedFields.add(field);
    }

    const token = this.tokens.generateToken();
    const now = new Date();
    const request: StudentApplicationCorrectionRequest = {
      id: new UniqueEntityId(),
      studentId: student.id,
      coordinatorId: actorId,
      fields: [...selectedFields],
      tokenHash: this.tokens.hashToken(token),
      createdAt: now,
      expiresAt: new Date(now.getTime() + this.validityInMs),
    };

    if (!(await this.corrections.createForPendingApplication(request))) {
      throw new InvalidStatusTransitionError("A candidatura não está mais pendente");
    }

    return {
      correctionRequestId: request.id.toString(),
      studentId: student.id.toString(),
      approvalStatus: ApprovalStatus.CORRECTION_REQUESTED,
      token,
      expiresAt: request.expiresAt,
    };
  }
}

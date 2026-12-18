import { Inject, Service } from "typedi";
import { BadRequestError } from "../../../domain/errors/bad-request.error";
import { ConflictError } from "../../../domain/errors/conflict.error";
import { UniqueEntityId } from "../../../domain/shared/unique-entity-id";
import { CORRECTION_ACCESS } from "../../tokens";
import { InvalidStudentError } from "../../../domain/errors/invalid-student.error";
import { EmergencyContact } from "../../../domain/identity/entities/emergency-contact.entity";
import { Student } from "../../../domain/identity/entities/student.entity";
import type { User } from "../../../domain/identity/entities/user.entity";
import { ApprovalStatus, EducationLevel, SchoolSituation, SchoolType } from "../../../domain/identity/enums";
import {
  STUDENT_APPLICATION_CORRECTION_FIELDS,
  type StudentApplicationCorrectionField,
} from "./request-student-application-correction.use-case";
import {
  loadCorrection,
  StudentApplicationCorrectionUnavailableError,
  type CorrectionAccess,
  type StudentApplicationCorrectionWriter,
} from "./student-application-correction";

function invalidField(field: string) {
  return new InvalidStudentError(`Valor inválido para ${field}`);
}

function text(value: unknown, field: string): string {
  if (typeof value !== "string") throw invalidField(field);
  return value;
}

function enumValue<T extends string>(value: unknown, values: readonly T[], field: string): T {
  const match = values.find((candidate) => candidate === value);
  if (match === undefined) throw invalidField(field);
  return match;
}

function birthDate(value: unknown): Date {
  const date = text(value, "birthDate");
  const parsed = new Date(date + "T00:00:00.000Z");
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    !Number.isFinite(parsed.getTime()) ||
    parsed.toISOString().slice(0, 10) !== date
  ) {
    throw invalidField("birthDate");
  }
  return parsed;
}

@Service()
export class SubmitStudentApplicationCorrectionUseCase {
  constructor(
    @Inject(CORRECTION_ACCESS)
    private readonly access: CorrectionAccess & { corrections: StudentApplicationCorrectionWriter },
  ) {}

  async execute({
    userId,
    correctionRequestId,
    changes,
  }: {
    userId: string;
    correctionRequestId: unknown;
    changes: unknown;
  }) {
    const { request, user, student } = await loadCorrection(this.access, userId);
    if (typeof correctionRequestId !== "string")
      throw new BadRequestError("Informe o identificador da solicitação de correção");
    if (!request.id.equals(new UniqueEntityId(correctionRequestId))) {
      throw new ConflictError(
        "A solicitação de correção mudou. Consulte o formulário novamente.",
        "STALE_CORRECTION_REQUEST",
      );
    }
    const { changedFields, values } = this.parseAllowedChanges(changes, request.fields);
    const now = new Date();
    const validated = this.validateCorrectedStudent(student, values, now);
    const name = this.applyNameCorrection(user, values, now);
    const corrected = this.restoreCorrectedStudent(student, validated);

    if (!(await this.access.corrections.complete({ request, student: corrected, changedFields, name, now })))
      throw new StudentApplicationCorrectionUnavailableError();

    return { studentId: student.id.toString(), approvalStatus: ApprovalStatus.PENDING };
  }

  private parseAllowedChanges(changes: unknown, allowedFields: readonly StudentApplicationCorrectionField[]) {
    if (!changes || typeof changes !== "object" || Array.isArray(changes)) {
      throw new InvalidStudentError("Envie os campos solicitados em changes");
    }

    const allowed = new Set<string>(allowedFields);
    const changedFields = new Set(
      STUDENT_APPLICATION_CORRECTION_FIELDS.filter((field) => Object.hasOwn(changes, field)),
    );
    for (const field of Object.keys(changes)) {
      if (!allowed.has(field) || !changedFields.has(field as StudentApplicationCorrectionField)) {
        throw new InvalidStudentError(`O campo ${field} não foi liberado para correção`);
      }
    }

    const missingFields = allowedFields.filter((field) => !changedFields.has(field));
    if (missingFields.length > 0) {
      throw new InvalidStudentError("Envie todos os campos solicitados para correção", "INVALID_STUDENT", {
        missingFields,
      });
    }

    return { changedFields, values: new Map<string, unknown>(Object.entries(changes)) };
  }

  private validateCorrectedStudent(student: Student, values: ReadonlyMap<string, unknown>, now: Date): Student {
    function read<T>(field: StudentApplicationCorrectionField, current: T, validate: (value: unknown) => T): T {
      return values.has(field) ? validate(values.get(field)) : current;
    }

    const currentContact = student.emergencyContact.toJSON();
    const contact = {
      name: read("emergencyContact.name", currentContact.name, (value) => text(value, "emergencyContact.name")),
      relationship: read("emergencyContact.relationship", currentContact.relationship, (value) =>
        text(value, "emergencyContact.relationship"),
      ),
      phone: read("emergencyContact.phone", currentContact.phone, (value) => text(value, "emergencyContact.phone")),
      isGuardian: read("emergencyContact.isGuardian", currentContact.isGuardian, (value) => {
        if (typeof value !== "boolean") throw invalidField("emergencyContact.isGuardian");
        return value;
      }),
    };
    return Student.create(
      {
        userId: student.id,
        birthDate: read("birthDate", student.birthDate, birthDate),
        educationLevel: read("educationLevel", student.educationLevel, (value) =>
          enumValue(value, Object.values(EducationLevel), "educationLevel"),
        ),
        schoolName: read("schoolName", student.schoolName, (value) => text(value, "schoolName")),
        schoolSituation: read("schoolSituation", student.schoolSituation, (value) =>
          enumValue(value, Object.values(SchoolSituation), "schoolSituation"),
        ),
        schoolType: read("schoolType", student.schoolType, (value) =>
          value === null ? null : enumValue(value, Object.values(SchoolType), "schoolType"),
        ),
        emergencyContact: contact,
      },
      now,
    );
  }

  private applyNameCorrection(user: User, values: ReadonlyMap<string, unknown>, now: Date): string | undefined {
    if (!values.has("name")) return undefined;

    user.correctFullName(text(values.get("name"), "name"), now);
    return user.name;
  }

  private restoreCorrectedStudent(student: Student, validated: Student): Student {
    return Student.restore(
      {
        ...validated.toJSON(),
        decidedBy: student.decidedBy,
        emergencyContact: EmergencyContact.restore(
          {
            ...validated.emergencyContact.toJSON(),
            phone: validated.emergencyContact.phone,
          },
          student.emergencyContact.id,
        ),
        createdAt: student.createdAt,
      },
      student.id,
    );
  }
}

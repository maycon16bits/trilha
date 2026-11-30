import { InvalidStatusTransitionError } from "../../errors/invalid-status-transition.error";
import { InvalidStudentError } from "../../errors/invalid-student.error";
import { BaseEntity } from "../../shared/base-entity";
import { UniqueEntityId } from "../../shared/unique-entity-id";
import { ApprovalStatus, EducationLevel, SchoolSituation, SchoolType } from "../enums";
import { CreateEmergencyContactInput, EmergencyContact } from "./emergency-contact.entity";

export interface StudentProps {
  birthDate: Date;
  educationLevel: EducationLevel;
  schoolName: string;
  schoolSituation: SchoolSituation;
  schoolType: SchoolType | null;
  approvalStatus: ApprovalStatus;
  decidedBy: UniqueEntityId | null;
  decidedAt: Date | null;
  rejectionReason: string | null;
  emergencyContact: EmergencyContact;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateStudentInput {
  userId: UniqueEntityId;
  birthDate: Date;
  educationLevel: EducationLevel;
  schoolName: string;
  schoolSituation: SchoolSituation;
  schoolType?: SchoolType | null;
  emergencyContact: CreateEmergencyContactInput;
}

const REFERENCE_TIME_ZONE = "America/Recife";
const MAJORITY_AGE = 18;

interface CalendarDay {
  year: number;
  month: number;
  day: number;
}

function todayIn(instant: Date): CalendarDay {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: REFERENCE_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(instant);
  const part = (type: string) => Number(parts.find((item) => item.type === type)?.value);

  return { year: part("year"), month: part("month"), day: part("day") };
}

function dayOf(birthDate: Date): CalendarDay {
  return {
    year: birthDate.getUTCFullYear(),
    month: birthDate.getUTCMonth() + 1,
    day: birthDate.getUTCDate(),
  };
}

function isAfter(a: CalendarDay, b: CalendarDay): boolean {
  return a.year > b.year || (a.year === b.year && (a.month > b.month || (a.month === b.month && a.day > b.day)));
}

export class Student extends BaseEntity<StudentProps> {
  static readonly SCHOOL_NAME_MAX_LENGTH = 150;

  private constructor(props: StudentProps, id: UniqueEntityId) {
    super(props, id);
  }

  static create(input: CreateStudentInput, now: Date): Student {
    if (Number.isNaN(input.birthDate.getTime())) {
      throw new InvalidStudentError("A data de nascimento é inválida");
    }
    if (isAfter(dayOf(input.birthDate), todayIn(now))) {
      throw new InvalidStudentError("A data de nascimento não pode estar no futuro");
    }

    const schoolName = input.schoolName.trim();
    if (schoolName.length === 0 || schoolName.length > Student.SCHOOL_NAME_MAX_LENGTH) {
      throw new InvalidStudentError(`O nome da escola deve ter entre 1 e ${Student.SCHOOL_NAME_MAX_LENGTH} caracteres`);
    }

    const student = new Student(
      {
        birthDate: new Date(input.birthDate),
        educationLevel: input.educationLevel,
        schoolName,
        schoolSituation: input.schoolSituation,
        schoolType: input.schoolType ?? null,
        approvalStatus: ApprovalStatus.PENDING,
        decidedBy: null,
        decidedAt: null,
        rejectionReason: null,
        emergencyContact: EmergencyContact.create(input.emergencyContact),
        createdAt: new Date(now),
        updatedAt: new Date(now),
      },
      input.userId,
    );

    return student;
  }

  static restore(props: StudentProps, id: UniqueEntityId): Student {
    return new Student(
      {
        ...props,
        birthDate: new Date(props.birthDate),
        decidedAt: props.decidedAt ? new Date(props.decidedAt) : null,
        createdAt: new Date(props.createdAt),
        updatedAt: new Date(props.updatedAt),
      },
      id,
    );
  }

  get birthDate(): Date {
    return new Date(this.props.birthDate);
  }

  get educationLevel(): EducationLevel {
    return this.props.educationLevel;
  }

  get schoolName(): string {
    return this.props.schoolName;
  }

  get schoolSituation(): SchoolSituation {
    return this.props.schoolSituation;
  }

  get schoolType(): SchoolType | null {
    return this.props.schoolType;
  }

  get approvalStatus(): ApprovalStatus {
    return this.props.approvalStatus;
  }

  get decidedBy(): UniqueEntityId | null {
    return this.props.decidedBy;
  }

  get decidedAt(): Date | null {
    return this.props.decidedAt ? new Date(this.props.decidedAt) : null;
  }

  get rejectionReason(): string | null {
    return this.props.rejectionReason;
  }

  get emergencyContact(): EmergencyContact {
    return this.props.emergencyContact;
  }

  get createdAt(): Date {
    return new Date(this.props.createdAt);
  }

  get updatedAt(): Date {
    return new Date(this.props.updatedAt);
  }

  ageAt(reference: Date): number {
    const birth = dayOf(this.props.birthDate);
    const today = todayIn(reference);
    const hadBirthdayThisYear = today.month > birth.month || (today.month === birth.month && today.day >= birth.day);

    return today.year - birth.year - (hadBirthdayThisYear ? 0 : 1);
  }

  isMinor(reference: Date): boolean {
    return this.ageAt(reference) < MAJORITY_AGE;
  }

  approve(approverId: UniqueEntityId, now: Date): void {
    this.assertPending(ApprovalStatus.APPROVED);

    this.props.approvalStatus = ApprovalStatus.APPROVED;
    this.props.decidedBy = approverId;
    this.props.decidedAt = new Date(now);
    this.props.rejectionReason = null;
    this.props.updatedAt = new Date(now);
  }

  reject(approverId: UniqueEntityId, reason: string, now: Date): void {
    const trimmed = reason.trim();
    if (trimmed.length === 0) {
      throw new InvalidStudentError("O motivo da rejeição é obrigatório");
    }
    this.assertPending(ApprovalStatus.REJECTED);

    this.props.approvalStatus = ApprovalStatus.REJECTED;
    this.props.decidedBy = approverId;
    this.props.decidedAt = new Date(now);
    this.props.rejectionReason = trimmed;
    this.props.updatedAt = new Date(now);
  }

  toJSON() {
    return {
      id: this.id.toString(),
      birthDate: this.props.birthDate,
      educationLevel: this.props.educationLevel,
      schoolName: this.props.schoolName,
      schoolSituation: this.props.schoolSituation,
      schoolType: this.props.schoolType,
      approvalStatus: this.props.approvalStatus,
      decidedBy: this.props.decidedBy,
      decidedAt: this.props.decidedAt,
      rejectionReason: this.props.rejectionReason,
      emergencyContact: {
        name: this.props.emergencyContact.name,
        relationship: this.props.emergencyContact.relationship,
        phone: this.props.emergencyContact.phone.value,
        isGuardian: this.props.emergencyContact.isGuardian,
      },
      createdAt: this.props.createdAt,
      updatedAt: this.props.updatedAt,
    };
  }

  private assertPending(target: ApprovalStatus): void {
    if (this.props.approvalStatus !== ApprovalStatus.PENDING) {
      throw new InvalidStatusTransitionError(`Não é possível ir de ${this.props.approvalStatus} para ${target}`);
    }
  }
}

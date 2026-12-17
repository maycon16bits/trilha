import { Student } from "../../domain/identity/entities/student.entity";
import { ApprovalStatus } from "../../domain/identity/enums";
import type {
  StudentApplicationSummary,
  StudentRepository,
} from "../../domain/identity/repositories/student.repository";
import type { UniqueEntityId } from "../../domain/shared/unique-entity-id";

export class InMemoryStudentRepository implements StudentRepository {
  private readonly students = new Map<string, Student>();

  async add(student: Student): Promise<void> {
    this.students.set(student.id.toString(), this.copy(student));
  }

  async findApplicationSummaries(): Promise<StudentApplicationSummary[]> {
    return [...this.students.values()].map((student) => ({
      userId: student.id.toString(),
      approvalStatus: student.approvalStatus,
      createdAt: student.createdAt,
    }));
  }

  async findById(id: UniqueEntityId): Promise<Student | null> {
    const student = this.students.get(id.toString());
    return student ? this.copy(student) : null;
  }

  async save(student: Student): Promise<void> {
    this.students.set(student.id.toString(), this.copy(student));
  }

  markCorrectionRequested(id: UniqueEntityId, now: Date): boolean {
    const student = this.students.get(id.toString());
    if (student?.approvalStatus !== ApprovalStatus.PENDING) return false;

    this.students.set(id.toString(), this.copy(student, ApprovalStatus.CORRECTION_REQUESTED, now));
    return true;
  }

  private copy(student: Student, approvalStatus = student.approvalStatus, updatedAt = student.updatedAt): Student {
    return Student.restore(
      {
        ...student.toJSON(),
        approvalStatus,
        updatedAt,
        decidedBy: student.decidedBy,
        emergencyContact: student.emergencyContact,
      },
      student.id,
    );
  }
}

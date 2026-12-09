import { Student } from "../../domain/identity/entities/student.entity";
import type { StudentRepository } from "../../domain/identity/repositories";
import type { UniqueEntityId } from "../../domain/shared/unique-entity-id";

export class InMemoryStudentRepository implements StudentRepository {
  private readonly students = new Map<string, Student>();

  async add(student: Student): Promise<void> {
    this.students.set(student.id.toString(), this.copy(student));
  }

  async findById(id: UniqueEntityId): Promise<Student | null> {
    const student = this.students.get(id.toString());
    return student ? this.copy(student) : null;
  }

  async save(student: Student): Promise<void> {
    this.students.set(student.id.toString(), this.copy(student));
  }

  private copy(student: Student): Student {
    return Student.restore(
      {
        ...student.toJSON(),
        decidedBy: student.decidedBy,
        emergencyContact: student.emergencyContact,
      },
      student.id,
    );
  }
}

import type { StudentRegistrationRepository } from "../../application/identity/Student/accept-student-invitation.use-case";
import type { Invitation } from "../../domain/identity/entities/invitation.entity";
import type { Student } from "../../domain/identity/entities/student.entity";
import type { User } from "../../domain/identity/entities/user.entity";
import type { UniqueEntityId } from "../../domain/shared/unique-entity-id";
import { InMemoryInvitationRepository } from "./in-memory-invitation.repository";
import { InMemoryUserRepository } from "./in-memory-user.repository";

export class InMemoryStudentRegistrationRepository implements StudentRegistrationRepository {
  private readonly students = new Map<string, Student>();

  constructor(
    private readonly users: InMemoryUserRepository,
    private readonly invitations: InMemoryInvitationRepository,
  ) {}

  findStudentById(id: UniqueEntityId): Student | null {
    return this.students.get(id.toString()) ?? null;
  }

  async findById(id: UniqueEntityId): Promise<Student | null> {
    return this.findStudentById(id);
  }

  async save(user: User, student: Student, invitation: Invitation): Promise<void> {
    await this.users.add(user);
    try {
      await this.invitations.save(invitation);
    } catch (error) {
      this.users.remove(user.id);
      throw error;
    }

    this.students.set(student.id.toString(), student);
  }
}

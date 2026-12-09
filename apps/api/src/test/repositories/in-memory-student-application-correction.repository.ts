import type {
  StudentApplicationCorrectionRequest,
  StudentApplicationCorrectionRequestRepository,
} from "../../application/identity/Student";
import type { InMemoryStudentRepository } from "./in-memory-student.repository";

export class InMemoryStudentApplicationCorrectionRepository implements StudentApplicationCorrectionRequestRepository {
  private readonly requests: StudentApplicationCorrectionRequest[] = [];

  constructor(private readonly students: InMemoryStudentRepository) {}

  get items(): readonly StudentApplicationCorrectionRequest[] {
    return this.requests.map((request) => this.copy(request));
  }

  async createForPendingApplication(request: StudentApplicationCorrectionRequest): Promise<boolean> {
    const savedRequest = this.copy(request);
    if (!this.students.markCorrectionRequested(savedRequest.studentId, savedRequest.createdAt)) return false;

    this.requests.push(savedRequest);
    return true;
  }

  private copy(request: StudentApplicationCorrectionRequest): StudentApplicationCorrectionRequest {
    return {
      ...request,
      fields: [...request.fields],
      createdAt: new Date(request.createdAt),
      expiresAt: new Date(request.expiresAt),
    };
  }
}

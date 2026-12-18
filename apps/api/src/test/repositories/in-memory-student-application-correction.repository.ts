import type {
  CompleteStudentApplicationCorrection,
  StoredStudentApplicationCorrection,
  StudentApplicationCorrectionDetails,
  StudentApplicationCorrectionDetailsReader,
  StudentApplicationCorrectionReader,
  StudentApplicationCorrectionSummary,
  StudentApplicationCorrectionSummaryReader,
  StudentApplicationCorrectionWriter,
  StudentApplicationCorrectionRequest,
  StudentApplicationCorrectionRequestRepository,
} from "../../application/identity/Student";
import { ApprovalStatus, UserStatus, UserRole } from "../../domain/identity/enums";
import type { InMemoryUserRepository } from "./in-memory-user.repository";
import type { InMemoryStudentRepository } from "./in-memory-student.repository";

export class InMemoryStudentApplicationCorrectionRepository
  implements
    StudentApplicationCorrectionRequestRepository,
    StudentApplicationCorrectionReader,
    StudentApplicationCorrectionDetailsReader,
    StudentApplicationCorrectionSummaryReader,
    StudentApplicationCorrectionWriter
{
  private readonly requests: StoredStudentApplicationCorrection[] = [];

  constructor(
    private readonly students: InMemoryStudentRepository,
    private readonly users?: InMemoryUserRepository,
  ) {}

  get items(): readonly StudentApplicationCorrectionRequest[] {
    return this.requests.map(({ completedAt: _completedAt, ...request }) => this.copy(request));
  }

  async createForPendingApplication(request: StudentApplicationCorrectionRequest): Promise<boolean> {
    const savedRequest = this.copy(request);
    if (!this.students.markCorrectionRequested(savedRequest.studentId, savedRequest.createdAt)) return false;

    this.requests.push({ ...savedRequest, completedAt: null });
    return true;
  }

  private latestRequests(ids: readonly string[], onlyOpen = false) {
    const selected = new Set(ids);
    const latest = new Map<string, StoredStudentApplicationCorrection>();
    for (const request of this.requests) {
      const studentId = request.studentId.toString();
      if (!selected.has(studentId) || (onlyOpen && request.completedAt)) continue;

      const current = latest.get(studentId);
      if (
        !current ||
        request.createdAt > current.createdAt ||
        (request.createdAt.getTime() === current.createdAt.getTime() && request.id.toString() > current.id.toString())
      ) {
        latest.set(studentId, request);
      }
    }

    return latest;
  }

  async findLatestByStudentId(studentId: string): Promise<StudentApplicationCorrectionDetails | null> {
    const latest = this.latestRequests([studentId]).get(studentId);
    if (!latest) return null;
    const { fields, reason, createdAt, expiresAt } = this.copy(latest);
    return { fields, reason, createdAt, expiresAt, completedAt: latest.completedAt && new Date(latest.completedAt) };
  }

  async findLatestByStudentIds(ids: readonly string[]): Promise<StudentApplicationCorrectionSummary[]> {
    return [...this.latestRequests(ids)].map(([studentId, request]) => ({
      studentId,
      createdAt: new Date(request.createdAt),
      expiresAt: new Date(request.expiresAt),
      completedAt: request.completedAt && new Date(request.completedAt),
    }));
  }

  async findLatestOpenByStudentId(studentId: string): Promise<StoredStudentApplicationCorrection | null> {
    const request = this.latestRequests([studentId], true).get(studentId);
    if (!request) return null;
    return { ...this.copy(request), completedAt: request.completedAt && new Date(request.completedAt) };
  }

  async complete({ request, student, name, now }: CompleteStudentApplicationCorrection): Promise<boolean> {
    const currentStudent = await this.students.findById(request.studentId);
    if (currentStudent?.approvalStatus !== ApprovalStatus.CORRECTION_REQUESTED) return false;

    if (this.users) {
      const user = await this.users.findById(request.studentId);
      if (user?.status !== UserStatus.ACTIVE || user.role !== UserRole.STUDENT) return false;
    }

    const stored = this.requests.find((item) => item.id.equals(request.id) && item.studentId.equals(request.studentId));
    if (!stored || stored.completedAt || stored.expiresAt <= now) return false;

    if (name !== undefined) {
      if (!this.users) throw new Error("O repositório de usuários é necessário para corrigir o nome");
      this.users.saveCorrectedName(request.studentId, name, now);
    }
    stored.completedAt = new Date(now);
    await this.students.save(student);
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

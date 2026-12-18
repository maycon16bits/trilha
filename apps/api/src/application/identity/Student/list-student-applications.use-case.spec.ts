import { createHash } from "node:crypto";
import { BadRequestError } from "../../../domain/errors/bad-request.error";
import { UnauthorizedError } from "../../../domain/errors/unauthorized.error";
import { Invitation } from "../../../domain/identity/entities/invitation.entity";
import { Student } from "../../../domain/identity/entities/student.entity";
import { User } from "../../../domain/identity/entities/user.entity";
import { ApprovalStatus, EducationLevel, SchoolSituation, UserRole } from "../../../domain/identity/enums";
import { Email, Phone } from "../../../domain/identity/value-objects";
import { UniqueEntityId } from "../../../domain/shared/unique-entity-id";
import { InMemoryInvitationRepository } from "../../../test/repositories/in-memory-invitation.repository";
import { InMemoryStudentApplicationCorrectionRepository } from "../../../test/repositories/in-memory-student-application-correction.repository";
import { InMemoryStudentRepository } from "../../../test/repositories/in-memory-student.repository";
import { InMemoryUserRepository } from "../../../test/repositories/in-memory-user.repository";
import { ListStudentApplicationsUseCase } from "./list-student-applications.use-case";

const invitedAt = new Date("2026-12-12T12:00:00Z");
const submittedAt = new Date("2026-12-13T12:00:00Z");
const requestedAt = new Date("2026-12-14T12:00:00Z");
const now = new Date("2026-12-16T12:00:00Z");
const expiresAt = new Date("2026-12-19T12:00:00Z");

function makeUser(name: string, email: string, role: UserRole) {
  return User.create({ name, email, role, phone: "81999999999", passwordHash: "password-hash" }, invitedAt);
}

describe("ListStudentApplicationsUseCase", () => {
  let users: InMemoryUserRepository;
  let students: InMemoryStudentRepository;
  let invitations: InMemoryInvitationRepository;
  let corrections: InMemoryStudentApplicationCorrectionRepository;
  let sut: ListStudentApplicationsUseCase;
  let coordinator: User;
  let coordinatorId: string;

  beforeEach(async () => {
    jest.useFakeTimers().setSystemTime(now);
    users = new InMemoryUserRepository();
    students = new InMemoryStudentRepository();
    invitations = new InMemoryInvitationRepository();
    corrections = new InMemoryStudentApplicationCorrectionRepository(students, users);
    sut = new ListStudentApplicationsUseCase(users, students, invitations, corrections);
    coordinator = makeUser("Coordenadora", "coord@example.com", UserRole.COORDINATOR);
    coordinatorId = coordinator.id.toString();
    await users.add(coordinator);
  });

  afterEach(() => jest.useRealTimers());

  async function invite(
    email: string,
    {
      created = invitedAt,
      expires = expiresAt,
      role = UserRole.STUDENT,
      userId,
      revoked = false,
    }: { created?: Date; expires?: Date; role?: UserRole; userId?: UniqueEntityId; revoked?: boolean } = {},
  ) {
    const invitation = Invitation.create(
      {
        email: Email.create(email),
        phone: Phone.create("81999999999"),
        role,
        tokenHash: createHash("sha256").update(email).update(created.toISOString()).digest("hex"),
        invitedBy: new UniqueEntityId(),
        expiresAt: expires,
      },
      created,
    );

    if (userId) invitation.accept(userId, submittedAt);
    if (revoked) invitation.revoke(created);
    await invitations.add(invitation);
    return invitation;
  }

  async function submit(name: string, email: string, date = submittedAt) {
    const user = makeUser(name, email, UserRole.STUDENT);
    const student = Student.create(
      {
        userId: user.id,
        birthDate: new Date("2007-01-01"),
        educationLevel: EducationLevel.HIGH_SCHOOL_3,
        schoolName: "Escola Estadual",
        schoolSituation: SchoolSituation.STUDYING,
        emergencyContact: { name: "Joana Silva", relationship: "mãe", phone: "81988887777", isGuardian: true },
      },
      date,
    );
    await Promise.all([users.add(user), students.add(student)]);
    return student;
  }

  async function requestCorrection(student: Student, deadline = expiresAt) {
    const request = {
      id: new UniqueEntityId(),
      studentId: student.id,
      coordinatorId: coordinator.id,
      fields: ["schoolName"] as const,
      reason: "Confira os dados informados.",
      tokenHash: "correction-hash",
      createdAt: requestedAt,
      expiresAt: deadline,
    };
    await corrections.createForPendingApplication(request);
    return { ...request, completedAt: null };
  }

  it("rejects missing, inactive and non-coordinator accounts", async () => {
    const teacher = makeUser("Teacher", "teacher@example.com", UserRole.TEACHER);
    coordinator.deactivate(now);
    await Promise.all([users.add(teacher), users.save(coordinator)]);

    for (const id of [new UniqueEntityId(), coordinator.id, teacher.id]) {
      await expect(sut.execute({ coordinatorId: id.toString() })).rejects.toBeInstanceOf(UnauthorizedError);
    }
  });

  it("returns empty pagination and rejects invalid pagination inputs", async () => {
    await expect(sut.execute({ coordinatorId })).resolves.toEqual({
      items: [],
      pagination: { page: 1, limit: 20, total: 0, totalPages: 0 },
    });
    await expect(sut.execute({ coordinatorId, page: 0 })).rejects.toBeInstanceOf(BadRequestError);
    await expect(sut.execute({ coordinatorId, limit: 101 })).rejects.toBeInstanceOf(BadRequestError);
  });

  it("lists the latest student invitation per email and replaces used invitations with the application", async () => {
    await invite("bruno@example.com", { revoked: true });
    const student = await submit("Bruno Santos", "bruno@example.com");
    const used = await invite("bruno@example.com", { created: new Date("2026-12-12T13:00:00Z"), userId: student.id });
    await invite("ANA@example.com", { expires: submittedAt });
    const latest = await invite("ana@example.com", { created: requestedAt });
    await invite("expired@example.com", { expires: now });
    await invite("revoked@example.com", { revoked: true });
    await invite("teacher@example.com", { role: UserRole.TEACHER });

    const { items } = await sut.execute({ coordinatorId });
    expect(items).toEqual([
      {
        invitationId: latest.id.toString(),
        studentId: null,
        name: null,
        email: "ana@example.com",
        status: "AWAITING_SUBMISSION",
        invitedAt: requestedAt,
        invitationExpiresAt: expiresAt,
        submittedAt: null,
        correction: null,
      },
      {
        invitationId: used.id.toString(),
        studentId: student.id.toString(),
        name: "Bruno Santos",
        email: "bruno@example.com",
        status: ApprovalStatus.PENDING,
        invitedAt: used.createdAt,
        invitationExpiresAt: expiresAt,
        submittedAt,
        correction: null,
      },
      expect.objectContaining({ email: "expired@example.com", status: "INVITATION_EXPIRED" }),
      expect.objectContaining({ email: "revoked@example.com", status: "INVITATION_REVOKED" }),
    ]);
  });

  it("derives correction expiry, preserves final decisions and filters by display status", async () => {
    const expired = await submit("Ana", "ana@example.com");
    const open = await submit("Bruno", "bruno@example.com");
    const approved = await submit("Camila", "camila@example.com");
    const rejected = await submit("Daniel", "daniel@example.com");
    await requestCorrection(expired, now);
    await requestCorrection(open);
    approved.approve(coordinator.id, now);
    rejected.reject(coordinator.id, "Os dados pertencem a outra pessoa", now);
    await Promise.all([students.save(approved), students.save(rejected)]);

    const { items } = await sut.execute({ coordinatorId });
    expect(items.map((item) => item.status)).toEqual([
      "CORRECTION_EXPIRED",
      ApprovalStatus.CORRECTION_REQUESTED,
      ApprovalStatus.APPROVED,
      ApprovalStatus.REJECTED,
    ]);
    await expect(sut.execute({ coordinatorId, status: "CORRECTION_EXPIRED" })).resolves.toMatchObject({
      items: [{ studentId: expired.id.toString(), correction: { requestedAt, expiresAt: now, completedAt: null } }],
      pagination: { total: 1, totalPages: 1 },
    });
    expect((await students.findById(expired.id))?.approvalStatus).toBe(ApprovalStatus.CORRECTION_REQUESTED);
  });

  it("uses the resubmission date in the pending queue and filters before pagination", async () => {
    const corrected = await submit("Ana Silva", "ana@example.com", invitedAt);
    const pending = await submit("Bruno Silva", "bruno@example.com");
    await submit("Camila Souza", "camila@example.com");
    await invite("silva@example.com");
    const request = await requestCorrection(corrected);
    await corrections.complete({ request, student: corrected, changedFields: new Set(), now });

    const input = { coordinatorId, status: ApprovalStatus.PENDING, search: " SILVA ", limit: 1 };
    await expect(sut.execute(input)).resolves.toMatchObject({
      items: [{ studentId: pending.id.toString(), correction: null }],
      pagination: { page: 1, total: 2, totalPages: 2 },
    });
    await expect(sut.execute({ ...input, page: 2 })).resolves.toMatchObject({
      items: [{ studentId: corrected.id.toString(), submittedAt: invitedAt, correction: { completedAt: now } }],
      pagination: { page: 2, total: 2, totalPages: 2 },
    });
  });
});

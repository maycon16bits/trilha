import { randomBytes } from "node:crypto";
import request from "supertest";
import { ListStudentApplicationsUseCase } from "../../application/identity/Student";
import {
  INVITATION_REPOSITORY,
  STUDENT_APPLICATION_CORRECTION_REPOSITORY,
  STUDENT_REPOSITORY,
  USER_REPOSITORY,
} from "../../application/tokens";
import { Invitation } from "../../domain/identity/entities/invitation.entity";
import { Student } from "../../domain/identity/entities/student.entity";
import { User } from "../../domain/identity/entities/user.entity";
import { ApprovalStatus, EducationLevel, SchoolSituation, UserRole } from "../../domain/identity/enums";
import { Email, Phone } from "../../domain/identity/value-objects";
import { UniqueEntityId } from "../../domain/shared/unique-entity-id";
import { createPrismaClient } from "../../infrastructure/database/prisma";
import { PrismaInvitationRepository } from "../../infrastructure/database/repositories/prisma-invitation.repository";
import { PrismaStudentApplicationCorrectionRepository } from "../../infrastructure/database/repositories/prisma-student-application-correction.repository";
import { PrismaStudentRepository } from "../../infrastructure/database/repositories/prisma-student.repository";
import { PrismaUserRepository } from "../../infrastructure/database/repositories/prisma-user.repository";
import { JwtAccessTokenService } from "../../infrastructure/security/jwt-access-token.service";
import { createStudentApplicationsTestApp } from "../../test/create-student-applications-test-app";

describe("GET /student-applications", () => {
  const route = "/student-applications";
  const phone = "81999998888";
  const tokens = new JwtAccessTokenService(randomBytes(32));
  let prisma: ReturnType<typeof createPrismaClient>;
  let app: ReturnType<typeof createStudentApplicationsTestApp>;
  let users: PrismaUserRepository;
  let students: PrismaStudentRepository;
  let invitations: PrismaInvitationRepository;
  let corrections: PrismaStudentApplicationCorrectionRepository;
  let coordinator: User;

  beforeAll(() => {
    const databaseUrl = process.env.TEST_DATABASE_URL;
    if (!databaseUrl) throw new Error("TEST_DATABASE_URL não foi configurada");

    prisma = createPrismaClient(databaseUrl);
    users = new PrismaUserRepository(prisma);
    students = new PrismaStudentRepository(prisma);
    invitations = new PrismaInvitationRepository(prisma);
    corrections = new PrismaStudentApplicationCorrectionRepository(prisma);
    app = createStudentApplicationsTestApp({
      prisma,
      accessTokenVerifier: tokens,
      services: [
        { id: ListStudentApplicationsUseCase, type: ListStudentApplicationsUseCase },
        { id: USER_REPOSITORY, value: users },
        { id: STUDENT_REPOSITORY, value: students },
        { id: INVITATION_REPOSITORY, value: invitations },
        { id: STUDENT_APPLICATION_CORRECTION_REPOSITORY, value: corrections },
      ],
    });
  });

  beforeEach(async () => {
    coordinator = await addAccount("Coordenação", "coord@example.com", UserRole.COORDINATOR);
    await prisma.staffProfile.create({ data: { userId: coordinator.id.toString() } });
  });

  afterAll(async () => {
    await prisma?.$disconnect();
  });

  async function addAccount(name: string, email: string, role: UserRole) {
    const user = User.create({ name, email, phone, role, passwordHash: "test-password-hash" }, new Date());
    await users.add(user);
    return user;
  }

  function bearer(user: User) {
    return `Bearer ${tokens.sign({ sub: user.id.toString(), role: user.role })}`;
  }

  async function addInvitation(email: string, user?: User) {
    const createdAt = new Date(Date.now() - 120_000);
    const invitation = Invitation.create(
      {
        role: UserRole.STUDENT,
        email: Email.create(email),
        phone: Phone.create(phone),
        tokenHash: randomBytes(32).toString("hex"),
        invitedBy: coordinator.id,
        expiresAt: new Date(Date.now() + 3_600_000),
      },
      createdAt,
    );
    if (user) invitation.accept(user.id, new Date());
    await invitations.add(invitation);
    return invitation;
  }

  async function addApplication(name: string, email: string) {
    const user = await addAccount(name, email, UserRole.STUDENT);
    const student = Student.create(
      {
        userId: user.id,
        birthDate: new Date("2007-01-01"),
        educationLevel: EducationLevel.HIGH_SCHOOL_3,
        schoolName: "Escola Estadual",
        schoolSituation: SchoolSituation.STUDYING,
        emergencyContact: { name: "Joana Silva", relationship: "mãe", phone, isGuardian: true },
      },
      new Date(),
    );
    await students.add(student);
    return addInvitation(email, user);
  }

  it("lists invitations and submitted applications from PostgreSQL", async () => {
    const open = await addInvitation("ana@example.com");
    const used = await addApplication("Bruno Santos", "bruno@example.com");

    const response = await request(app)
      .get(route)
      .set("Authorization", bearer(coordinator))
      .expect(200)
      .expect("Cache-Control", "no-store");

    expect(response.body).toEqual({
      items: [
        {
          invitationId: used.id.toString(),
          studentId: used.userId?.toString(),
          name: "Bruno Santos",
          email: used.email.value,
          status: ApprovalStatus.PENDING,
          invitedAt: used.createdAt.toISOString(),
          invitationExpiresAt: used.expiresAt.toISOString(),
          submittedAt: used.usedAt?.toISOString(),
          correction: null,
        },
        {
          invitationId: open.id.toString(),
          studentId: null,
          name: null,
          email: open.email.value,
          status: "AWAITING_SUBMISSION",
          invitedAt: open.createdAt.toISOString(),
          invitationExpiresAt: open.expiresAt.toISOString(),
          submittedAt: null,
          correction: null,
        },
      ],
      pagination: { page: 1, limit: 20, total: 2, totalPages: 1 },
    });
  });

  it("filters by status and name before paginating", async () => {
    await addApplication("Ana Silva", "ana@example.com");
    const second = await addApplication("Bruno Silva", "bruno@example.com");
    await addApplication("Camila Souza", "camila@example.com");
    await addInvitation("silva@example.com");

    const response = await request(app)
      .post(route + "/search")
      .set("Authorization", bearer(coordinator))
      .query({ status: ApprovalStatus.PENDING, page: 2, limit: 1 })
      .send({ search: " SILVA " })
      .expect(200);

    expect(response.body).toEqual({
      items: [expect.objectContaining({ invitationId: second.id.toString(), status: ApprovalStatus.PENDING })],
      pagination: { page: 2, limit: 1, total: 2, totalPages: 2 },
    });
  });

  it("returns a persisted correction with the expired display status", async () => {
    const invitation = await addApplication("Ana Silva", "ana@example.com");
    const studentId = invitation.userId!;
    const createdAt = new Date(Date.now() - 60_000);
    const expiresAt = new Date(Date.now() - 30_000);
    await expect(
      corrections.createForPendingApplication({
        id: new UniqueEntityId(),
        studentId,
        coordinatorId: coordinator.id,
        fields: ["schoolName"],
        reason: "Confira os dados informados.",
        tokenHash: randomBytes(32).toString("hex"),
        createdAt,
        expiresAt,
      }),
    ).resolves.toBe(true);

    const response = await request(app)
      .get(route)
      .set("Authorization", bearer(coordinator))
      .query({ status: "CORRECTION_EXPIRED" })
      .expect(200);

    expect(response.body.items).toEqual([
      expect.objectContaining({
        studentId: studentId.toString(),
        status: "CORRECTION_EXPIRED",
        correction: { requestedAt: createdAt.toISOString(), expiresAt: expiresAt.toISOString(), completedAt: null },
      }),
    ]);
    expect((await students.findById(studentId))?.approvalStatus).toBe(ApprovalStatus.CORRECTION_REQUESTED);
  });

  it("rejects unauthenticated, non-coordinator and inactive accounts", async () => {
    await request(app).get(route).expect(401);
    const teacher = await addAccount("Professor", "teacher@example.com", UserRole.TEACHER);
    await request(app).get(route).set("Authorization", bearer(teacher)).expect(403);

    coordinator.deactivate(new Date());
    await users.save(coordinator);
    await request(app).get(route).set("Authorization", bearer(coordinator)).expect(401);
  });

  it.each(["search=Ana", "page=0", "limit=101", "page=1.5", "status=UNKNOWN", "status=PENDING&status=APPROVED"])(
    "returns 400 for an invalid query (%s)",
    async (query) => {
      const response = await request(app)
        .get(`${route}?${query}`)
        .set("Authorization", bearer(coordinator))
        .expect(400);
      expect(response.body.error.code).toBe("BAD_REQUEST");
    },
  );
});

import { randomBytes, randomUUID } from "node:crypto";
import request from "supertest";
import {
  RequestStudentApplicationCorrectionUseCase,
  ViewStudentApplicationUseCase,
} from "../../application/identity/Student";
import { Student } from "../../domain/identity/entities/student.entity";
import { User } from "../../domain/identity/entities/user.entity";
import { ApprovalStatus, EducationLevel, SchoolSituation, UserRole } from "../../domain/identity/enums";
import { createPrismaClient } from "../../infrastructure/database/prisma";
import { PrismaStudentApplicationCorrectionRepository } from "../../infrastructure/database/repositories/prisma-student-application-correction.repository";
import { PrismaStudentRepository } from "../../infrastructure/database/repositories/prisma-student.repository";
import { PrismaUserRepository } from "../../infrastructure/database/repositories/prisma-user.repository";
import { CryptoService } from "../../infrastructure/security/crypto.service";
import { JwtAccessTokenService } from "../../infrastructure/security/jwt-access-token.service";
import { createStudentApplicationsTestApp } from "../../test/create-student-applications-test-app";

describe("Student application correction details", () => {
  const tokens = new JwtAccessTokenService(randomBytes(32));
  const fields = ["schoolName", "emergencyContact.phone"];
  const reason = "Confira a escola e o telefone de emergência.";
  let prisma: ReturnType<typeof createPrismaClient>;
  let app: ReturnType<typeof createStudentApplicationsTestApp>;
  let users: PrismaUserRepository;
  let students: PrismaStudentRepository;
  let studentId: string;
  let coordinatorId: string;
  let authorization: string;
  let route: string;

  beforeAll(() => {
    const url = process.env.TEST_DATABASE_URL;
    if (!url) throw new Error("TEST_DATABASE_URL não foi configurada");
    prisma = createPrismaClient(url);
    users = new PrismaUserRepository(prisma);
    students = new PrismaStudentRepository(prisma);
    const corrections = new PrismaStudentApplicationCorrectionRepository(prisma);
    app = createStudentApplicationsTestApp({
      prisma,
      accessTokenVerifier: tokens,
      services: [
        {
          id: RequestStudentApplicationCorrectionUseCase,
          value: new RequestStudentApplicationCorrectionUseCase(users, students, corrections, new CryptoService()),
        },
        { id: ViewStudentApplicationUseCase, value: new ViewStudentApplicationUseCase(users, students, corrections) },
      ],
    });
  });

  async function createAccount(role: UserRole) {
    const user = User.create(
      {
        name: "Maria Silva",
        role,
        email: role + "@example.com",
        phone: "81999998888",
        passwordHash: "unused",
      },
      new Date(),
    );
    await users.add(user);
    return user;
  }

  beforeEach(async () => {
    const coordinator = await createAccount(UserRole.COORDINATOR);
    const applicant = await createAccount(UserRole.STUDENT);
    coordinatorId = coordinator.id.toString();
    studentId = applicant.id.toString();
    authorization = "Bearer " + tokens.sign({ sub: coordinatorId, role: coordinator.role });
    route = "/student-applications/" + studentId;
    await students.add(
      Student.create(
        {
          userId: applicant.id,
          birthDate: new Date("2007-01-01"),
          educationLevel: EducationLevel.HIGH_SCHOOL_3,
          schoolName: "Escola Estadual",
          schoolSituation: SchoolSituation.STUDYING,
          emergencyContact: { name: "Joana Silva", relationship: "mãe", phone: "81988887777", isGuardian: true },
        },
        new Date(),
      ),
    );
  });

  afterAll(async () => {
    await prisma?.$disconnect();
  });

  function details() {
    return request(app).get(route).set("Authorization", authorization).expect(200);
  }

  function requestCorrection(body: object) {
    return request(app)
      .post(route + "/request-correction")
      .set("Authorization", authorization)
      .send(body);
  }

  it("returns null before any request and preserves completed requests created without a reason", async () => {
    expect((await details()).body.correction).toBeNull();
    const createdAt = new Date(Date.now() - 60000);
    const completedAt = new Date(Date.now() - 30000);
    const expiresAt = new Date(Date.now() + 60000);
    await prisma.studentApplicationCorrection.create({
      data: {
        id: randomUUID(),
        studentId,
        coordinatorId,
        fields: ["name"],
        tokenHash: randomBytes(32).toString("hex"),
        createdAt,
        completedAt,
        expiresAt,
      },
    });
    expect((await details()).body.correction).toEqual({
      fields: ["name"],
      reason: null,
      requestedAt: createdAt.toISOString(),
      completedAt: completedAt.toISOString(),
      expiresAt: expiresAt.toISOString(),
    });
  });

  it("persists the trimmed reason and returns only the latest correction without credentials", async () => {
    await prisma.studentApplicationCorrection.create({
      data: {
        id: randomUUID(),
        studentId,
        coordinatorId,
        fields: ["name"],
        reason: "Confira o nome.",
        tokenHash: randomBytes(32).toString("hex"),
        createdAt: new Date(Date.now() - 60000),
        completedAt: new Date(Date.now() - 30000),
        expiresAt: new Date(Date.now() + 60000),
      },
    });
    const { body } = await requestCorrection({ fields, reason: "  " + reason + "  " }).expect(201);
    const stored = await prisma.studentApplicationCorrection.findUniqueOrThrow({
      where: { id: body.correctionRequestId },
    });
    expect(stored).toMatchObject({ studentId, coordinatorId, fields, reason });
    await requestCorrection({ fields, reason: "Outro motivo" }).expect(409);
    const response = await details();
    expect(response.body.student.approvalStatus).toBe(ApprovalStatus.CORRECTION_REQUESTED);
    expect(response.body.correction).toEqual({
      fields,
      reason,
      requestedAt: stored.createdAt.toISOString(),
      expiresAt: body.expiresAt,
      completedAt: null,
    });
    expect(await prisma.studentApplicationCorrection.count({ where: { studentId } })).toBe(2);
  });

  it.each([undefined, null, "   ", 42])(
    "rejects invalid reason %p without changing the pending application",
    async (invalid) => {
      await requestCorrection({ fields, reason: invalid }).expect(400);
      const response = await details();
      expect(response.body.correction).toBeNull();
      expect(response.body.student.approvalStatus).toBe(ApprovalStatus.PENDING);
    },
  );
});

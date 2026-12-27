import { randomBytes, randomUUID } from "node:crypto";
import request from "supertest";
import {
  ApproveStudentApplicationUseCase,
  RequestStudentApplicationCorrectionUseCase,
  SubmitStudentApplicationCorrectionUseCase,
  ViewStudentApplicationCorrectionUseCase,
} from "../../../application/identity/student";
import { Student } from "../../../domain/identity/entities/student.entity";
import { User } from "../../../domain/identity/entities/user.entity";
import { ApprovalStatus, EducationLevel, SchoolSituation, UserRole } from "../../../domain/identity/enums";
import { createPrismaClient } from "../../../infrastructure/database/prisma";
import { PrismaStudentApplicationCorrectionRepository } from "../../../infrastructure/database/repositories/prisma-student-application-correction.repository";
import { PrismaStudentRepository } from "../../../infrastructure/database/repositories/prisma-student.repository";
import { PrismaUserRepository } from "../../../infrastructure/database/repositories/prisma-user.repository";
import { JwtAccessTokenService } from "../../../infrastructure/security/jwt-access-token.service";
import { createStudentApplicationsTestApp } from "../../../test/create-student-applications-test-app";

describe("Authenticated student application correction", () => {
  const formRoute = "/student-applications/correction/form";
  const submitRoute = "/student-applications/correction/submit";
  const fields = ["name", "emergencyContact.phone", "schoolName"];
  const reason = "Confira os dados informados.";
  const changes = { name: "Ana Silva", "emergencyContact.phone": "81977776666", schoolName: "Escola Estadual" };
  const tokens = new JwtAccessTokenService(randomBytes(32));
  let prisma: ReturnType<typeof createPrismaClient>;
  let app: ReturnType<typeof createStudentApplicationsTestApp>;
  let users: PrismaUserRepository;
  let students: PrismaStudentRepository;
  let corrections: PrismaStudentApplicationCorrectionRepository;
  let coordinator: User;
  let applicant: User;
  let student: Student;
  let coordinatorAuthorization: string;
  let authorization: string;
  let requestRoute: string;

  beforeAll(() => {
    const url = process.env.TEST_DATABASE_URL;
    if (!url) throw new Error("TEST_DATABASE_URL não foi configurada");
    prisma = createPrismaClient(url);
    users = new PrismaUserRepository(prisma);
    students = new PrismaStudentRepository(prisma);
    corrections = new PrismaStudentApplicationCorrectionRepository(prisma);
  });

  async function addAccount(email: string, role = UserRole.STUDENT) {
    const user = User.create(
      { name: "Maria Silva", email, role, phone: "81999998888", passwordHash: "unused" },
      new Date(),
    );
    await users.add(user);
    return user;
  }

  async function addApplication(email: string) {
    const user = await addAccount(email);
    const profile = Student.create(
      {
        userId: user.id,
        birthDate: new Date("2007-01-01"),
        educationLevel: EducationLevel.HIGH_SCHOOL_3,
        schoolName: "Escola Estadual",
        schoolSituation: SchoolSituation.STUDYING,
        emergencyContact: { name: "Joana Silva", relationship: "mãe", phone: "81988887777", isGuardian: true },
      },
      new Date(),
    );
    await students.add(profile);
    return { user, profile };
  }

  function bearer(user: User) {
    return "Bearer " + tokens.sign({ sub: user.id.toString(), role: user.role });
  }

  beforeEach(async () => {
    const access = { users, students, corrections };
    app = createStudentApplicationsTestApp({
      prisma,
      accessTokenVerifier: tokens,
      services: [
        { id: ApproveStudentApplicationUseCase, value: new ApproveStudentApplicationUseCase(users, students) },
        {
          id: RequestStudentApplicationCorrectionUseCase,
          value: new RequestStudentApplicationCorrectionUseCase(users, students, corrections),
        },
        { id: ViewStudentApplicationCorrectionUseCase, value: new ViewStudentApplicationCorrectionUseCase(access) },
        { id: SubmitStudentApplicationCorrectionUseCase, value: new SubmitStudentApplicationCorrectionUseCase(access) },
      ],
    });
    coordinator = await addAccount("coordinator@example.com", UserRole.COORDINATOR);
    const result = await addApplication("student@example.com");
    applicant = result.user;
    student = result.profile;
    requestRoute = "/student-applications/" + applicant.id + "/request-correction";
    coordinatorAuthorization = bearer(coordinator);
    authorization = bearer(applicant);
  });

  afterAll(async () => {
    await prisma?.$disconnect();
  });

  function ask(body: object = { fields, reason }, auth = coordinatorAuthorization) {
    return request(app).post(requestRoute).set("Authorization", auth).send(body);
  }

  async function createCorrection() {
    const response = await ask().expect(201);
    return response.body.correctionRequestId as string;
  }

  function form(auth = authorization) {
    return request(app).get(formRoute).set("Authorization", auth);
  }

  function submit(id: string, patch: object = changes, auth = authorization) {
    return request(app).post(submitRoute).set("Authorization", auth).send({ correctionRequestId: id, changes: patch });
  }

  describe("POST /student-applications/:studentId/request-correction", () => {
    it("persists a request without generating a correction token", async () => {
      const result = await ask().expect(201).expect("Cache-Control", "no-store");
      expect(result.body).toEqual({
        correctionRequestId: expect.any(String),
        studentId: applicant.id.toString(),
        approvalStatus: ApprovalStatus.CORRECTION_REQUESTED,
        expiresAt: expect.any(String),
      });
      const stored = await prisma.studentApplicationCorrection.findUniqueOrThrow({
        where: { id: result.body.correctionRequestId },
      });
      expect(stored).toMatchObject({
        studentId: applicant.id.toString(),
        coordinatorId: coordinator.id.toString(),
        fields,
        reason,
        tokenHash: null,
        completedAt: null,
      });
      expect((await students.findById(applicant.id))?.approvalStatus).toBe(ApprovalStatus.CORRECTION_REQUESTED);
    });

    it("rejects missing JWT, wrong role and inactive coordinators", async () => {
      await request(app).post(requestRoute).send({ fields, reason }).expect(401);
      await ask({ fields, reason }, authorization).expect(403);
      coordinator.deactivate(new Date());
      await users.save(coordinator);
      await ask().expect(401);
      expect(await prisma.studentApplicationCorrection.count()).toBe(0);
    });

    it("rejects missing and malformed application identifiers", async () => {
      for (const [id, status] of [
        [randomUUID(), 404],
        ["invalid-id", 400],
      ] as const) {
        await request(app)
          .post("/student-applications/" + id + "/request-correction")
          .set("Authorization", coordinatorAuthorization)
          .send({ fields, reason })
          .expect(status);
      }
    });

    it.each([{}, { fields }, { fields, reason: " " }, { fields: [], reason }, { fields: ["email"], reason }])(
      "rejects invalid input %j",
      async (body) => {
        await ask(body).expect(400);
        expect(await prisma.studentApplicationCorrection.count()).toBe(0);
      },
    );

    it("rejects duplicate requests for the same pending application", async () => {
      await createCorrection();
      await ask().expect(409);
      expect(await prisma.studentApplicationCorrection.count()).toBe(1);
    });
  });

  describe("GET /student-applications/correction/form", () => {
    it("returns only the current allowed values, reason, identifier and deadline", async () => {
      const id = await createCorrection();
      const response = await form().expect(200).expect("Cache-Control", "no-store");
      expect(response.body).toEqual({
        correctionRequestId: id,
        reason,
        fields,
        requestedAt: expect.any(String),
        expiresAt: expect.any(String),
        form: {
          name: applicant.name,
          schoolName: student.schoolName,
          emergencyContact: { phone: student.emergencyContact.phone.value },
        },
      });
      await form().expect(200);
      expect((await prisma.studentApplicationCorrection.findUniqueOrThrow({ where: { id } })).completedAt).toBeNull();
    });

    it("rejects unauthenticated, invalid, revoked and wrong-role sessions", async () => {
      await createCorrection();
      await request(app).get(formRoute).expect(401);
      await form("Bearer invalid").expect(401);
      await form(coordinatorAuthorization).expect(403);
      const teacher = await addAccount("teacher@example.com", UserRole.TEACHER);
      await form(bearer(teacher)).expect(403);
      tokens.revoke(authorization.slice(7));
      await form().expect(401);
    });

    it("rejects a student without an open request and does not read another student's form", async () => {
      await createCorrection();
      const other = await addApplication("other@example.com");
      await form(bearer(other.user)).query({ studentId: applicant.id.toString() }).expect(410);
    });

    it("rejects an inactive account", async () => {
      await createCorrection();
      applicant.deactivate(new Date());
      await users.save(applicant);
      await form().expect(401);
    });

    it("rejects a request at expiration", async () => {
      const id = await createCorrection();
      await prisma.studentApplicationCorrection.update({
        where: { id },
        data: { expiresAt: new Date(Date.now() - 1000) },
      });
      await form().expect(410);
      await submit(id).expect(410);
    });
  });

  describe("POST /student-applications/correction/submit", () => {
    it("accepts an existing legacy request using the student's session, not the legacy token", async () => {
      const id = await createCorrection();
      await prisma.studentApplicationCorrection.update({
        where: { id },
        data: { tokenHash: randomBytes(32).toString("hex"), reason: null },
      });
      await form("Bearer legacy-token").expect(401);
      expect((await form().expect(200)).body.reason).toBeNull();
      await submit(id).expect(200);
      expect(
        (await prisma.studentApplicationCorrection.findUniqueOrThrow({ where: { id } })).completedAt,
      ).not.toBeNull();
    });

    it("requires all allowed fields, accepts confirmations and keeps the request open on failure", async () => {
      const id = await createCorrection();
      await request(app).post(submitRoute).set("Authorization", authorization).send({ changes }).expect(400);
      const incomplete = await submit(id, {
        name: changes.name,
        "emergencyContact.phone": changes["emergencyContact.phone"],
      }).expect(400);
      expect(incomplete.body.error.details.missingFields).toEqual(["schoolName"]);
      await submit(id, { ...changes, "emergencyContact.name": "Outro Nome" }).expect(400);
      await submit(id, { ...changes, name: "Ana" }).expect(400);
      expect((await users.findById(applicant.id))?.name).toBe(applicant.name);
      expect((await prisma.studentApplicationCorrection.findUniqueOrThrow({ where: { id } })).completedAt).toBeNull();
      const approveRoute = "/student-applications/" + applicant.id + "/approve";
      await request(app).post(approveRoute).set("Authorization", coordinatorAuthorization).expect(409);
      await submit(id).expect(200).expect("Cache-Control", "no-store");
      expect((await users.findById(applicant.id))?.name).toBe("Ana Silva");
      expect((await students.findById(applicant.id))?.toJSON()).toMatchObject({
        approvalStatus: ApprovalStatus.PENDING,
        schoolName: student.schoolName,
        emergencyContact: { ...student.emergencyContact.toJSON(), phone: "81977776666" },
      });
      await form().expect(410);
      await submit(id).expect(410);
      await request(app).post(approveRoute).set("Authorization", coordinatorAuthorization).expect(200);
    });

    it("rejects a stale form after a new request is created", async () => {
      const oldId = await createCorrection();
      await submit(oldId).expect(200);
      const newId = await createCorrection();
      expect(newId).not.toBe(oldId);
      const result = await submit(oldId).expect(409);
      expect(result.body.error.code).toBe("STALE_CORRECTION_REQUEST");
      expect((await form().expect(200)).body.correctionRequestId).toBe(newId);
      expect(
        (await prisma.studentApplicationCorrection.findUniqueOrThrow({ where: { id: newId } })).completedAt,
      ).toBeNull();
      await submit(newId).expect(200);
    });

    it("rejects attempts to submit another student's request and rejects incompatible roles", async () => {
      const id = await createCorrection();
      const other = await addApplication("other@example.com");
      const otherAuth = bearer(other.user);
      await request(app).post(submitRoute).send({ correctionRequestId: id, changes }).expect(401);
      await submit(id, changes, coordinatorAuthorization).expect(403);
      await submit(id, changes, otherAuth).expect(410);
      const second = await request(app)
        .post("/student-applications/" + other.user.id + "/request-correction")
        .set("Authorization", coordinatorAuthorization)
        .send({ fields, reason })
        .expect(201);
      await submit(id, changes, otherAuth).expect(409);
      await submit(second.body.correctionRequestId, changes, otherAuth).expect(200);
      expect((await prisma.studentApplicationCorrection.findUniqueOrThrow({ where: { id } })).completedAt).toBeNull();
    });

    it("denies invalid and inactive student sessions without completing the request", async () => {
      const id = await createCorrection();
      await submit(id, changes, "Bearer invalid").expect(401);
      applicant.deactivate(new Date());
      await users.save(applicant);
      await submit(id).expect(401);
      expect((await prisma.studentApplicationCorrection.findUniqueOrThrow({ where: { id } })).completedAt).toBeNull();
    });

    it("accepts only one concurrent submission and updates records atomically", async () => {
      const id = await createCorrection();
      const responses = await Promise.all([submit(id), submit(id, { ...changes, name: "Paula Silva" })]);
      expect(responses.map((r) => r.status).sort()).toEqual([200, 410]);
      const winner = responses[0].status === 200 ? "Ana Silva" : "Paula Silva";
      expect((await users.findById(applicant.id))?.name).toBe(winner);
      expect((await students.findById(applicant.id))?.approvalStatus).toBe(ApprovalStatus.PENDING);
      expect(
        (await prisma.studentApplicationCorrection.findUniqueOrThrow({ where: { id } })).completedAt,
      ).not.toBeNull();
    });
  });
});

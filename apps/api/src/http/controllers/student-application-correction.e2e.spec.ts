import {
  ViewStudentApplicationUseCase,
  RejectStudentApplicationUseCase,
  RequestStudentApplicationCorrectionUseCase,
  SubmitStudentApplicationCorrectionUseCase,
  ViewStudentApplicationCorrectionUseCase,
} from "../../application/identity/Student";
import { StudentApplicationsController } from "./student-applications.controller";
import request from "supertest";
import { createApp } from "../../app";
import { Student } from "../../domain/identity/entities/student.entity";
import { User } from "../../domain/identity/entities/user.entity";
import { ApprovalStatus, EducationLevel, SchoolSituation, UserRole } from "../../domain/identity/enums";
import { UniqueEntityId } from "../../domain/shared/unique-entity-id";
import { CryptoService } from "../../infrastructure/security/crypto.service";
import { InMemoryStudentApplicationCorrectionRepository } from "../../test/repositories/in-memory-student-application-correction.repository";
import { InMemoryStudentRepository } from "../../test/repositories/in-memory-student.repository";
import { InMemoryUserRepository } from "../../test/repositories/in-memory-user.repository";

const formRoute = "/student-applications/correction/form";
const submitRoute = "/student-applications/correction/submit";

async function setup(validityInMs = 60_000) {
  const users = new InMemoryUserRepository();
  const students = new InMemoryStudentRepository();
  const corrections = new InMemoryStudentApplicationCorrectionRepository(students, users);
  const tokens = new CryptoService();
  const now = new Date();
  const user = User.create(
    {
      name: "Maria Silva",
      email: "student@example.com",
      passwordHash: "hash",
      role: UserRole.STUDENT,
      phone: "81999998888",
    },
    now,
  );
  const student = Student.create(
    {
      userId: user.id,
      birthDate: new Date("2007-01-01"),
      educationLevel: EducationLevel.HIGH_SCHOOL_3,
      schoolName: "Escola Estadual",
      schoolSituation: SchoolSituation.STUDYING,
      emergencyContact: { name: "Joana Silva", relationship: "mãe", phone: "81988887777", isGuardian: true },
    },
    now,
  );

  await users.add(user);
  await students.add(student);
  const token = tokens.generateToken();
  const fields = ["name", "emergencyContact.phone"] as const;
  await corrections.createForPendingApplication({
    id: new UniqueEntityId(),
    studentId: user.id,
    coordinatorId: new UniqueEntityId(),
    fields,
    tokenHash: tokens.hashToken(token),
    createdAt: now,
    expiresAt: new Date(now.getTime() + validityInMs),
  });

  const access = { users, students, corrections, tokens };
  const app = createApp({
    prisma: { $queryRaw: jest.fn() },
    controllers: [StudentApplicationsController],
    services: [
      { id: ViewStudentApplicationCorrectionUseCase, value: new ViewStudentApplicationCorrectionUseCase(access) },
      { id: SubmitStudentApplicationCorrectionUseCase, value: new SubmitStudentApplicationCorrectionUseCase(access) },
      { id: ViewStudentApplicationUseCase, value: null },
      { id: RejectStudentApplicationUseCase, value: null },
      { id: RequestStudentApplicationCorrectionUseCase, value: null },
    ],
  });
  return { app, user, student, users, students, fields, authorization: `Bearer ${token}` };
}

describe("GET /student-applications/correction/form", () => {
  it("returns the form and allowed fields without consuming the token", async () => {
    const { app, authorization, fields, student, user } = await setup();
    const response = await request(app)
      .get(formRoute)
      .set("Authorization", authorization)
      .expect(200)
      .expect("Cache-Control", "no-store");

    expect(response.body).toEqual({
      fields,
      expiresAt: expect.any(String),
      form: {
        name: user.name,
        birthDate: "2007-01-01",
        educationLevel: student.educationLevel,
        schoolName: student.schoolName,
        schoolSituation: student.schoolSituation,
        schoolType: student.schoolType,
        emergencyContact: student.emergencyContact.toJSON(),
      },
    });
    await request(app).get(formRoute).set("Authorization", authorization).expect(200);
  });

  it.each(["", "Bearer unknown", "Basic invalid"])(
    "returns 410 for an unavailable credential (%s)",
    async (authorization) => {
      const { app } = await setup();
      const query = request(app).get(formRoute);
      if (authorization) query.set("Authorization", authorization);
      const response = await query.expect(410);
      expect(response.body.error.code).toBe("STUDENT_APPLICATION_CORRECTION_UNAVAILABLE");
    },
  );

  it("returns 410 for an expired token", async () => {
    const { app, authorization } = await setup(-1);
    await request(app).get(formRoute).set("Authorization", authorization).expect(410);
  });
});

describe("POST /student-applications/correction/submit", () => {
  const changes = { name: "Ana Silva", "emergencyContact.phone": "81977776666" };

  it("saves only allowed corrections, returns pending and consumes the token", async () => {
    const { app, authorization, user, student, users, students } = await setup();
    await request(app)
      .post(submitRoute)
      .set("Authorization", authorization)
      .send({ changes })
      .expect(200, { studentId: user.id.toString(), approvalStatus: ApprovalStatus.PENDING })
      .expect("Cache-Control", "no-store");

    expect((await users.findById(user.id))?.name).toBe("Ana Silva");
    expect((await students.findById(user.id))?.toJSON()).toMatchObject({
      approvalStatus: ApprovalStatus.PENDING,
      emergencyContact: { ...student.emergencyContact.toJSON(), phone: "81977776666" },
    });
    await request(app).post(submitRoute).set("Authorization", authorization).send({ changes }).expect(410);
    await request(app).get(formRoute).set("Authorization", authorization).expect(410);
  });

  it.each([{}, { changes: { ...changes, "emergencyContact.name": "Outro Nome" } }])(
    "returns 400 for invalid corrections (%j) and keeps the token available",
    async (body) => {
      const { app, authorization, user, users } = await setup();
      const response = await request(app).post(submitRoute).set("Authorization", authorization).send(body).expect(400);
      expect(response.body.error.code).toBe("INVALID_STUDENT");
      expect((await users.findById(user.id))?.name).toBe(user.name);
      await request(app).get(formRoute).set("Authorization", authorization).expect(200);
    },
  );

  it("returns 410 without a correction token", async () => {
    const { app } = await setup();
    await request(app).post(submitRoute).send({ changes }).expect(410);
  });

  it("returns 410 for an expired correction token", async () => {
    const { app, authorization } = await setup(-1);
    await request(app).post(submitRoute).set("Authorization", authorization).send({ changes }).expect(410);
  });
});

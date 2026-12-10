import {
  RejectStudentApplicationUseCase,
  RequestStudentApplicationCorrectionUseCase,
  ViewStudentApplicationCorrectionUseCase,
  SubmitStudentApplicationCorrectionUseCase,
  ViewStudentApplicationUseCase,
} from "../../application/identity/Student";
import { StudentApplicationsController } from "./student-applications.controller";
import { randomBytes, randomUUID } from "node:crypto";
import request from "supertest";
import { createApp } from "../../app";
import { Student } from "../../domain/identity/entities/student.entity";
import { User } from "../../domain/identity/entities/user.entity";
import { EducationLevel, SchoolSituation, SchoolType, UserRole } from "../../domain/identity/enums";
import { JwtAccessTokenService } from "../../infrastructure/security/jwt-access-token.service";
import { InMemoryUserRepository } from "../../test/repositories/in-memory-user.repository";

describe("GET /student-applications/:studentId", () => {
  const now = new Date("2026-12-08T12:00:00Z");
  const birthDate = new Date("2007-01-01");
  const emergencyContact = { name: "Joana Silva", relationship: "mãe", phone: "81988887777", isGuardian: true };
  const tokens = new JwtAccessTokenService(randomBytes(32));
  const coordinator = User.create(
    {
      name: "Coordenação",
      email: "coordenador@example.com",
      phone: "81999998888",
      role: UserRole.COORDINATOR,
      passwordHash: "unused",
    },
    now,
  );
  const applicant = User.create(
    {
      name: "Maria Silva",
      email: "aluna@example.com",
      phone: "81999997777",
      role: UserRole.STUDENT,
      passwordHash: "unused",
    },
    now,
  );
  const profile = Student.create(
    {
      userId: applicant.id,
      birthDate,
      educationLevel: EducationLevel.HIGH_SCHOOL_3,
      schoolName: "Escola Estadual",
      schoolSituation: SchoolSituation.STUDYING,
      schoolType: SchoolType.PUBLIC,
      emergencyContact,
    },
    now,
  );

  const route = `/student-applications/${applicant.id}`;
  let app: ReturnType<typeof createApp>;
  let users: InMemoryUserRepository;

  function bearer(user: User) {
    return `Bearer ${tokens.sign({ sub: user.id.toString(), role: user.role })}`;
  }

  beforeEach(async () => {
    users = new InMemoryUserRepository();
    await users.add(coordinator);
    await users.add(applicant);
    app = createApp({
      prisma: { $queryRaw: jest.fn() },
      accessTokenVerifier: tokens,
      controllers: [StudentApplicationsController],
      services: [
        {
          id: ViewStudentApplicationUseCase,
          value: new ViewStudentApplicationUseCase(users, {
            async findById(id) {
              return profile.id.equals(id) ? profile : null;
            },
          }),
        },
        { id: RejectStudentApplicationUseCase, value: null },
        { id: RequestStudentApplicationCorrectionUseCase, value: null },
        { id: ViewStudentApplicationCorrectionUseCase, value: null },
        { id: SubmitStudentApplicationCorrectionUseCase, value: null },
      ],
    });
  });

  it("returns the application details to an active coordinator", async () => {
    const response = await request(app)
      .get(route)
      .set("Authorization", bearer(coordinator))
      .expect(200)
      .expect("Cache-Control", "no-store");

    expect(response.body).toEqual({
      user: {
        id: applicant.id.toString(),
        name: "Maria Silva",
        email: "aluna@example.com",
        phone: "81999997777",
        role: "STUDENT",
        status: "ACTIVE",
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
      },
      student: {
        id: applicant.id.toString(),
        birthDate: birthDate.toISOString(),
        educationLevel: "HIGH_SCHOOL_3",
        schoolName: "Escola Estadual",
        schoolSituation: "STUDYING",
        schoolType: "PUBLIC",
        approvalStatus: "PENDING",
        decidedAt: null,
        rejectionReason: null,
        emergencyContact,
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
      },
    });
  });

  it("returns 401 when the JWT is missing", async () => {
    const response = await request(app).get(route).expect(401);
    expect(response.body.error.code).toBe("UNAUTHORIZED");
  });

  it("returns 403 when a student requests their own application", async () => {
    await request(app).get(route).set("Authorization", bearer(applicant)).expect(403);
  });

  it("returns 401 when the coordinator account is inactive", async () => {
    const inactive = User.create(
      {
        name: "Coordenação",
        email: "inativo@example.com",
        phone: "81999996666",
        role: UserRole.COORDINATOR,
        passwordHash: "unused",
      },
      now,
    );
    inactive.deactivate(now);
    await users.add(inactive);

    await request(app).get(route).set("Authorization", bearer(inactive)).expect(401);
  });

  it("returns 404 when the application does not exist", async () => {
    const response = await request(app)
      .get(`/student-applications/${randomUUID()}`)
      .set("Authorization", bearer(coordinator))
      .expect(404);
    expect(response.body.error.code).toBe("STUDENT_APPLICATION_NOT_FOUND");
  });

  it("returns 400 when the student ID is not a UUID", async () => {
    const response = await request(app)
      .get("/student-applications/invalido")
      .set("Authorization", bearer(coordinator))
      .expect(400);
    expect(response.body.error.code).toBe("BAD_REQUEST");
  });
});

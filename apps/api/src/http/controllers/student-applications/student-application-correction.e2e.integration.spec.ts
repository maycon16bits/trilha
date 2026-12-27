import { randomBytes, randomUUID } from "node:crypto";
import { Student } from "../../../domain/identity/entities/student.entity";
import { User } from "../../../domain/identity/entities/user.entity";
import { ApprovalStatus, EducationLevel, SchoolSituation, UserRole } from "../../../domain/identity/enums";
import { PrismaStudentRepository } from "../../../infrastructure/database/repositories/prisma-student.repository";
import { PrismaUserRepository } from "../../../infrastructure/database/repositories/prisma-user.repository";
import { expectResponse, makeRequest, type ApiError } from "../../../test/make-request";
import { prisma, tokens } from "../../../test/integration-api";

interface CorrectionForm {
  correctionRequestId: string;
  reason: string | null;
}

describe("Authenticated student application correction", () => {
  const formRoute = "/student-applications/correction/form";
  const submitRoute = "/student-applications/correction/submit";
  const fields = ["name", "emergencyContact.phone", "schoolName"];
  const reason = "Confira os dados informados.";
  const changes = { name: "Ana Silva", "emergencyContact.phone": "81977776666", schoolName: "Escola Estadual" };
  const users = new PrismaUserRepository(prisma);
  const students = new PrismaStudentRepository(prisma);
  let coordinator: User;
  let applicant: User;
  let student: Student;
  let coordinatorAuthorization: string;
  let authorization: string;
  let requestRoute: string;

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
    coordinator = await addAccount("coordinator@example.com", UserRole.COORDINATOR);
    await prisma.staffProfile.create({ data: { userId: coordinator.id.toString() } });
    const result = await addApplication("student@example.com");
    applicant = result.user;
    student = result.profile;
    requestRoute = "/student-applications/" + applicant.id + "/request-correction";
    coordinatorAuthorization = bearer(coordinator);
    authorization = bearer(applicant);
  });

  function ask(body: object = { fields, reason }, auth = coordinatorAuthorization) {
    return { method: "post", path: requestRoute, headers: { Authorization: auth }, body } as const;
  }

  async function createCorrection() {
    const response = await expectResponse<{ correctionRequestId: string; expiresAt: string }>(ask(), 201);
    return response.body.correctionRequestId;
  }

  function form(auth = authorization) {
    return { method: "get", path: formRoute, headers: { Authorization: auth } } as const;
  }

  function submit(id: string, patch: object = changes, auth = authorization) {
    return {
      method: "post",
      path: submitRoute,
      headers: { Authorization: auth },
      body: { correctionRequestId: id, changes: patch },
    } as const;
  }

  describe("POST /student-applications/:studentId/request-correction", () => {
    it("persists a request without generating a correction token", async () => {
      const result = await expectResponse<{ correctionRequestId: string; expiresAt: string }>(ask(), 201, {
        headers: { "Cache-Control": "no-store" },
      });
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
      await expectResponse({ method: "post", path: requestRoute, body: { fields, reason } }, 401);
      await expectResponse(ask({ fields, reason }, authorization), 403);
      coordinator.deactivate(new Date());
      await users.save(coordinator);
      await expectResponse(ask(), 401);
      expect(await prisma.studentApplicationCorrection.count()).toBe(0);
    });

    it("rejects missing and malformed application identifiers", async () => {
      for (const [id, status] of [
        [randomUUID(), 404],
        ["invalid-id", 400],
      ] as const) {
        await expectResponse(
          {
            method: "post",
            path: "/student-applications/" + id + "/request-correction",
            headers: { Authorization: coordinatorAuthorization },
            body: { fields, reason },
          },
          status,
        );
      }
    });

    it.each([{}, { fields }, { fields, reason: " " }, { fields: [], reason }, { fields: ["email"], reason }])(
      "rejects invalid input %j",
      async (body) => {
        await expectResponse(ask(body), 400);
        expect(await prisma.studentApplicationCorrection.count()).toBe(0);
      },
    );

    it("rejects duplicate requests for the same pending application", async () => {
      await createCorrection();
      await expectResponse(ask(), 409);
      expect(await prisma.studentApplicationCorrection.count()).toBe(1);
    });
  });

  describe("GET /student-applications/correction/form", () => {
    it("returns only the current allowed values, reason, identifier and deadline", async () => {
      const id = await createCorrection();
      const response = await expectResponse<CorrectionForm>(form(), 200, {
        headers: { "Cache-Control": "no-store" },
      });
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
      await expectResponse(form(), 200);
      expect((await prisma.studentApplicationCorrection.findUniqueOrThrow({ where: { id } })).completedAt).toBeNull();
    });

    it("rejects unauthenticated, invalid, revoked and wrong-role sessions", async () => {
      await createCorrection();
      await expectResponse({ method: "get", path: formRoute }, 401);
      await expectResponse(form("Bearer invalid"), 401);
      await expectResponse(form(coordinatorAuthorization), 403);
      const teacher = await addAccount("teacher@example.com", UserRole.TEACHER);
      await expectResponse(form(bearer(teacher)), 403);
      tokens.revoke(authorization.slice(7));
      await expectResponse(form(), 401);
    });

    it("rejects a student without an open request and does not read another student's form", async () => {
      await createCorrection();
      const other = await addApplication("other@example.com");
      await expectResponse({ ...form(bearer(other.user)), query: { studentId: applicant.id.toString() } }, 410);
    });

    it("rejects an inactive account", async () => {
      await createCorrection();
      applicant.deactivate(new Date());
      await users.save(applicant);
      await expectResponse(form(), 401);
    });

    it("rejects a request at expiration", async () => {
      const id = await createCorrection();
      await prisma.studentApplicationCorrection.update({
        where: { id },
        data: { expiresAt: new Date(Date.now() - 1000) },
      });
      await expectResponse(form(), 410);
      await expectResponse(submit(id), 410);
    });
  });

  describe("POST /student-applications/correction/submit", () => {
    it("accepts an existing legacy request using the student's session, not the legacy token", async () => {
      const id = await createCorrection();
      await prisma.studentApplicationCorrection.update({
        where: { id },
        data: { tokenHash: randomBytes(32).toString("hex"), reason: null },
      });
      await expectResponse(form("Bearer legacy-token"), 401);
      expect((await expectResponse<CorrectionForm>(form(), 200)).body.reason).toBeNull();
      await expectResponse(submit(id), 200);
      expect(
        (await prisma.studentApplicationCorrection.findUniqueOrThrow({ where: { id } })).completedAt,
      ).not.toBeNull();
    });

    it("requires all allowed fields, accepts confirmations and keeps the request open on failure", async () => {
      const id = await createCorrection();
      await expectResponse(
        { method: "post", path: submitRoute, headers: { Authorization: authorization }, body: { changes } },
        400,
      );
      const incomplete = await expectResponse<{ error: { details: { missingFields: string[] } } }>(
        submit(id, {
          name: changes.name,
          "emergencyContact.phone": changes["emergencyContact.phone"],
        }),
        400,
      );
      expect(incomplete.body.error.details.missingFields).toEqual(["schoolName"]);
      await expectResponse(submit(id, { ...changes, "emergencyContact.name": "Outro Nome" }), 400);
      await expectResponse(submit(id, { ...changes, name: "Ana" }), 400);
      expect((await users.findById(applicant.id))?.name).toBe(applicant.name);
      expect((await prisma.studentApplicationCorrection.findUniqueOrThrow({ where: { id } })).completedAt).toBeNull();
      const approveRoute = "/student-applications/" + applicant.id + "/approve";
      await expectResponse(
        { method: "post", path: approveRoute, headers: { Authorization: coordinatorAuthorization } },
        409,
      );
      await expectResponse(submit(id), 200, { headers: { "Cache-Control": "no-store" } });
      expect((await users.findById(applicant.id))?.name).toBe("Ana Silva");
      expect((await students.findById(applicant.id))?.toJSON()).toMatchObject({
        approvalStatus: ApprovalStatus.PENDING,
        schoolName: student.schoolName,
        emergencyContact: { ...student.emergencyContact.toJSON(), phone: "81977776666" },
      });
      await expectResponse(form(), 410);
      await expectResponse(submit(id), 410);
      await expectResponse(
        { method: "post", path: approveRoute, headers: { Authorization: coordinatorAuthorization } },
        200,
      );
    });

    it("rejects a stale form after a new request is created", async () => {
      const oldId = await createCorrection();
      await expectResponse(submit(oldId), 200);
      const newId = await createCorrection();
      expect(newId).not.toBe(oldId);
      const result = await expectResponse<ApiError>(submit(oldId), 409);
      expect(result.body.error.code).toBe("STALE_CORRECTION_REQUEST");
      expect((await expectResponse<CorrectionForm>(form(), 200)).body.correctionRequestId).toBe(newId);
      expect(
        (await prisma.studentApplicationCorrection.findUniqueOrThrow({ where: { id: newId } })).completedAt,
      ).toBeNull();
      await expectResponse(submit(newId), 200);
    });

    it("rejects attempts to submit another student's request and rejects incompatible roles", async () => {
      const id = await createCorrection();
      const other = await addApplication("other@example.com");
      const otherAuth = bearer(other.user);
      await expectResponse({ method: "post", path: submitRoute, body: { correctionRequestId: id, changes } }, 401);
      await expectResponse(submit(id, changes, coordinatorAuthorization), 403);
      await expectResponse(submit(id, changes, otherAuth), 410);
      const second = await expectResponse<{ correctionRequestId: string; expiresAt: string }>(
        {
          method: "post",
          path: "/student-applications/" + other.user.id + "/request-correction",
          headers: { Authorization: coordinatorAuthorization },
          body: { fields, reason },
        },
        201,
      );
      await expectResponse(submit(id, changes, otherAuth), 409);
      await expectResponse(submit(second.body.correctionRequestId, changes, otherAuth), 200);
      expect((await prisma.studentApplicationCorrection.findUniqueOrThrow({ where: { id } })).completedAt).toBeNull();
    });

    it("denies invalid and inactive student sessions without completing the request", async () => {
      const id = await createCorrection();
      await expectResponse(submit(id, changes, "Bearer invalid"), 401);
      applicant.deactivate(new Date());
      await users.save(applicant);
      await expectResponse(submit(id), 401);
      expect((await prisma.studentApplicationCorrection.findUniqueOrThrow({ where: { id } })).completedAt).toBeNull();
    });

    it("accepts only one concurrent submission and updates records atomically", async () => {
      const id = await createCorrection();
      const responses = await Promise.all([
        makeRequest(submit(id)),
        makeRequest(submit(id, { ...changes, name: "Paula Silva" })),
      ]);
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

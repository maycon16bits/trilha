import { Student } from "../../../domain/identity/entities/student.entity";
import { ApprovalStatus, EducationLevel, SchoolSituation } from "../../../domain/identity/enums";
import { UniqueEntityId } from "../../../domain/shared/unique-entity-id";
import { PrismaStudentRepository } from "./prisma-student.repository";

describe("PrismaStudentRepository", () => {
  const now = new Date("2026-12-08T12:00:00Z");
  const birthDate = new Date("2005-01-01");
  const student = Student.create(
    {
      userId: new UniqueEntityId(),
      birthDate,
      educationLevel: EducationLevel.HIGH_SCHOOL_3,
      schoolName: "Escola Estadual",
      schoolSituation: SchoolSituation.STUDYING,
      emergencyContact: { name: "Joana Silva", relationship: "mãe", phone: "(81) 98888-7777", isGuardian: true },
    },
    now,
  );

  it("creates the student and nests the emergency contact in the same query", async () => {
    const create = jest.fn().mockResolvedValue({});
    const repository = new PrismaStudentRepository({
      student: { create, findMany: jest.fn(), findUnique: jest.fn(), updateMany: jest.fn() },
    });

    await repository.add(student);

    expect(create).toHaveBeenCalledTimes(1);
    expect(create).toHaveBeenCalledWith({
      data: {
        userId: student.id.toString(),
        birthDate,
        educationLevel: EducationLevel.HIGH_SCHOOL_3,
        schoolName: "Escola Estadual",
        schoolSituation: SchoolSituation.STUDYING,
        schoolType: null,
        approvalStatus: ApprovalStatus.PENDING,
        createdAt: now,
        updatedAt: now,
        emergencyContact: {
          create: {
            id: student.emergencyContact.id.toString(),
            name: "Joana Silva",
            relationship: "mãe",
            phone: student.emergencyContact.phone.value,
            isGuardian: true,
          },
        },
      },
    });
  });

  it("propagates the write error to the enclosing transaction", async () => {
    const error = new Error("student write failed");
    const create = jest.fn().mockRejectedValue(error);
    const repository = new PrismaStudentRepository({
      student: { create, findMany: jest.fn(), findUnique: jest.fn(), updateMany: jest.fn() },
    });

    await expect(repository.add(student)).rejects.toBe(error);
  });

  it("persists a rejection only while the application is pending", async () => {
    const updateMany = jest.fn().mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 });
    const repository = new PrismaStudentRepository({
      student: { create: jest.fn(), findMany: jest.fn(), findUnique: jest.fn(), updateMany },
    });
    const coordinatorId = new UniqueEntityId();
    const rejected = Student.restore(
      {
        ...student.toJSON(),
        emergencyContact: student.emergencyContact,
        decidedBy: null,
      },
      student.id,
    );
    rejected.reject(coordinatorId, "Dados de terceiros", now);

    await repository.save(rejected);

    expect(updateMany).toHaveBeenCalledWith({
      where: { userId: student.id.toString(), approvalStatus: ApprovalStatus.PENDING },
      data: {
        approvalStatus: ApprovalStatus.REJECTED,
        approvedBy: coordinatorId.toString(),
        approvedAt: now,
        rejectionReason: "Dados de terceiros",
        updatedAt: now,
      },
    });
    await expect(repository.save(rejected)).rejects.toMatchObject({ code: "INVALID_STATUS_TRANSITION" });
  });

  it("selects student IDs, application statuses and original submission dates", async () => {
    const summary = { userId: student.id.toString(), approvalStatus: ApprovalStatus.PENDING, createdAt: now };
    const findMany = jest.fn().mockResolvedValue([summary]);
    const repository = new PrismaStudentRepository({
      student: { create: jest.fn(), findUnique: jest.fn(), updateMany: jest.fn(), findMany },
    });

    await expect(repository.findApplicationSummaries()).resolves.toEqual([summary]);
    expect(findMany).toHaveBeenCalledWith({ select: { userId: true, approvalStatus: true, createdAt: true } });
  });
});

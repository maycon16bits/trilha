import { Student } from "../../domain/identity/entities/student.entity";
import { ApprovalStatus, EducationLevel, SchoolSituation, SchoolType } from "../../domain/identity/enums";
import { UniqueEntityId } from "../../domain/shared/unique-entity-id";
import { InMemoryStudentRepository } from "./in-memory-student.repository";

const submittedAt = new Date("2026-12-08T12:00:00Z");
const decidedAt = new Date("2026-12-09T12:00:00Z");
const rejectionReason = "Os dados apresentados pertencem a outra pessoa.";

function makeStudent(schoolName = "Escola Estadual") {
  return Student.create(
    {
      userId: new UniqueEntityId(),
      birthDate: new Date("2007-01-01"),
      educationLevel: EducationLevel.HIGH_SCHOOL_3,
      schoolName,
      schoolSituation: SchoolSituation.STUDYING,
      schoolType: SchoolType.PUBLIC,
      emergencyContact: { name: "Joana Silva", relationship: "mãe", phone: "81988887777", isGuardian: true },
    },
    submittedAt,
  );
}

describe("InMemoryStudentRepository", () => {
  let repository: InMemoryStudentRepository;

  beforeEach(() => {
    repository = new InMemoryStudentRepository();
  });

  it("finds the correct student by ID and restores all profile fields", async () => {
    const student = makeStudent();
    await repository.add(makeStudent("Outra escola"));
    await repository.add(student);

    const found = await repository.findById(new UniqueEntityId(student.id.toString()));

    expect(found).toBeInstanceOf(Student);
    expect(found?.toJSON()).toEqual(student.toJSON());
    expect(found?.emergencyContact.id.toString()).toBe(student.emergencyContact.id.toString());
  });

  it("returns null when no student matches the ID", async () => {
    await repository.add(makeStudent());

    await expect(repository.findById(new UniqueEntityId())).resolves.toBeNull();
  });

  it("stores a snapshot when adding a student", async () => {
    const student = makeStudent();
    await repository.add(student);

    student.reject(new UniqueEntityId(), rejectionReason, decidedAt);

    expect((await repository.findById(student.id))?.approvalStatus).toBe(ApprovalStatus.PENDING);
  });

  it("persists a decision only after saving the retrieved student", async () => {
    const student = makeStudent();
    const coordinatorId = new UniqueEntityId();
    await repository.add(student);

    const updated = (await repository.findById(student.id))!;
    updated.reject(coordinatorId, rejectionReason, decidedAt);

    expect((await repository.findById(student.id))?.toJSON()).toEqual(student.toJSON());

    await repository.save(updated);

    expect((await repository.findById(student.id))?.toJSON()).toEqual({
      ...student.toJSON(),
      approvalStatus: ApprovalStatus.REJECTED,
      rejectionReason,
      decidedBy: coordinatorId.toString(),
      decidedAt,
      updatedAt: decidedAt,
    });
  });

  it("stores a snapshot when saving a student", async () => {
    const student = makeStudent();
    await repository.add(student);
    await repository.save(student);

    student.approve(new UniqueEntityId(), decidedAt);

    expect((await repository.findById(student.id))?.approvalStatus).toBe(ApprovalStatus.PENDING);
  });

  it("lists the stored application status and original submission date", async () => {
    const student = makeStudent();
    student.reject(new UniqueEntityId(), rejectionReason, decidedAt);
    await repository.add(student);

    await expect(repository.findApplicationSummaries()).resolves.toEqual([
      { userId: student.id.toString(), approvalStatus: ApprovalStatus.REJECTED, createdAt: submittedAt },
    ]);
  });
});

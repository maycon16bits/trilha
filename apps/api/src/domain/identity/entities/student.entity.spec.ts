import { InvalidEmergencyContactError } from "../../errors/invalid-emergency-contact.error";
import { InvalidStatusTransitionError } from "../../errors/invalid-status-transition.error";
import { InvalidStudentError } from "../../errors/invalid-student.error";
import { UniqueEntityId } from "../../shared/unique-entity-id";
import { ApprovalStatus, EducationLevel, SchoolSituation, SchoolType } from "../enums";
import { EmergencyContact } from "./emergency-contact.entity";
import { CreateStudentInput, Student } from "./student.entity";

const NOW = new Date("2026-11-25T15:00:00.000Z");
const LATER = new Date("2026-11-26T15:00:00.000Z");
const APPROVER = new UniqueEntityId();

const day = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

const todayInRecife = (instant: Date) =>
  day(new Intl.DateTimeFormat("en-CA", { timeZone: "America/Recife" }).format(instant));

const addDays = (date: Date, days: number) => {
  const result = new Date(date);
  result.setUTCDate(result.getUTCDate() + days);
  return result;
};

const bornYearsAgo = (years: number, instant: Date = NOW, dayOffset = 0) => {
  const birth = todayInRecife(instant);
  birth.setUTCFullYear(birth.getUTCFullYear() - years);
  return addDays(birth, dayOffset);
};

const DEFAULT_BIRTH_DATE = bornYearsAgo(17);

function makeInput(overrides: Partial<CreateStudentInput> = {}): CreateStudentInput {
  return {
    userId: new UniqueEntityId(),
    birthDate: DEFAULT_BIRTH_DATE,
    educationLevel: EducationLevel.HIGH_SCHOOL_3,
    schoolName: "Escola Estadual Central",
    schoolSituation: SchoolSituation.STUDYING,
    schoolType: SchoolType.PUBLIC,
    emergencyContact: { name: "Maria da Silva", relationship: "Mãe", phone: "81999998888", isGuardian: true },
    ...overrides,
  };
}

function makeStudent(overrides: Partial<CreateStudentInput> = {}, now = NOW) {
  return Student.create(makeInput(overrides), now);
}

describe("Student.create", () => {
  it("is born PENDING, with no decision recorded", () => {
    const student = makeStudent();

    expect(student.approvalStatus).toBe(ApprovalStatus.PENDING);
    expect(student.decidedBy).toBeNull();
    expect(student.decidedAt).toBeNull();
    expect(student.rejectionReason).toBeNull();
    expect(student.createdAt).toEqual(NOW);
    expect(student.updatedAt).toEqual(NOW);
  });

  it("uses the user id as its own id", () => {
    const userId = new UniqueEntityId();

    expect(makeStudent({ userId }).id.equals(userId)).toBe(true);
  });

  it("keeps the school type optional", () => {
    expect(makeStudent({ schoolType: undefined }).schoolType).toBeNull();
  });

  it("trims the school name", () => {
    expect(makeStudent({ schoolName: "  Escola X  " }).schoolName).toBe("Escola X");
  });

  it.each(["", "   ", "a".repeat(151)])("rejects an invalid school name (%#)", (schoolName) => {
    expect(() => makeStudent({ schoolName })).toThrow(InvalidStudentError);
  });

  it("accepts a school name with 150 characters", () => {
    expect(() => makeStudent({ schoolName: "a".repeat(150) })).not.toThrow();
  });

  it("rejects a birth date in the future", () => {
    const tomorrow = addDays(todayInRecife(NOW), 1);

    expect(() => makeStudent({ birthDate: tomorrow })).toThrow(InvalidStudentError);
  });

  it("accepts a birth date equal to today (Recife)", () => {
    expect(() => makeStudent({ birthDate: todayInRecife(NOW) })).not.toThrow();
  });

  it("uses the Recife day, not UTC, to decide what is 'future'", () => {
    const lateNight = new Date("2026-11-26T01:00:00.000Z");

    const todayRecife = todayInRecife(lateNight);
    const todayUtc = day(lateNight.toISOString().slice(0, 10));

    expect(todayUtc.getTime()).toBeGreaterThan(todayRecife.getTime()); // o cenário só vale se UTC já virou o dia
    expect(() => makeStudent({ birthDate: todayRecife }, lateNight)).not.toThrow();
    expect(() => makeStudent({ birthDate: todayUtc }, lateNight)).toThrow(InvalidStudentError);
  });

  it("rejects an invalid date", () => {
    expect(() => makeStudent({ birthDate: new Date("abc") })).toThrow(InvalidStudentError);
  });

  it("creates the emergency contact from the input", () => {
    const student = makeStudent();

    expect(student.emergencyContact).toBeInstanceOf(EmergencyContact);
    expect(student.emergencyContact.name).toBe("Maria da Silva");
    expect(student.emergencyContact.relationship).toBe("Mãe");
    expect(student.emergencyContact.phone).toBe("81999998888");
    expect(student.emergencyContact.isGuardian).toBe(true);
  });

  it("rejects an invalid emergency contact", () => {
    const emergencyContact = { name: "", relationship: "Mãe", phone: "81999998888", isGuardian: true };

    expect(() => makeStudent({ emergencyContact })).toThrow(InvalidEmergencyContactError);
  });

  it("accepts a contact that is not the guardian", () => {
    const emergencyContact = { name: "Ana", relationship: "Tia", phone: "81999998888", isGuardian: false };

    expect(makeStudent({ emergencyContact }).emergencyContact.isGuardian).toBe(false);
  });

  it("does not require a guardian for a minor while D24 is open", () => {
    const emergencyContact = { name: "Ana", relationship: "Tia", phone: "81999998888", isGuardian: false };

    expect(() => makeStudent({ birthDate: bornYearsAgo(10), emergencyContact })).not.toThrow();
  });
});

describe("Student.ageAt", () => {
  const ageOn = (birthDate: Date, reference: Date) =>
    makeStudent({ birthDate }, new Date("2026-01-01T15:00:00Z")).ageAt(reference);

  it("is 17 on the day before the 18th birthday (17 years and 364 days)", () => {
    expect(ageOn(bornYearsAgo(18, NOW, 1), NOW)).toBe(17);
  });

  it("is 18 on the exact birthday", () => {
    expect(ageOn(bornYearsAgo(18), NOW)).toBe(18);
  });

  it("is 18 the day after the birthday", () => {
    expect(ageOn(bornYearsAgo(18, NOW, -1), NOW)).toBe(18);
  });

  it("uses the Recife calendar day, not UTC", () => {
    const lateNight = new Date("2026-11-26T01:00:00.000Z");

    const birth = bornYearsAgo(18, lateNight, 1);

    expect(ageOn(birth, lateNight)).toBe(17);
  });

  it("handles a Feb 29 birthday: counts the year only on Mar 1 in non-leap years", () => {
    expect(ageOn(day("2004-02-29"), new Date("2026-02-28T15:00:00Z"))).toBe(21);
    expect(ageOn(day("2004-02-29"), new Date("2026-03-01T15:00:00Z"))).toBe(22);
  });

  it("handles a Feb 29 birthday in a leap year", () => {
    expect(ageOn(day("2004-02-29"), new Date("2028-02-29T15:00:00Z"))).toBe(24);
  });
});

describe("Student.isMinor", () => {
  it("is true at 17 years and 364 days and false at 18", () => {
    const seventeen = makeStudent({ birthDate: bornYearsAgo(18, NOW, 1) });
    const eighteen = makeStudent({ birthDate: bornYearsAgo(18) });

    expect(seventeen.isMinor(NOW)).toBe(true);
    expect(eighteen.isMinor(NOW)).toBe(false);
  });
});

describe("Student.approve", () => {
  it("moves PENDING to APPROVED and records who and when", () => {
    const student = makeStudent();

    student.approve(APPROVER, LATER);

    expect(student.approvalStatus).toBe(ApprovalStatus.APPROVED);
    expect(student.decidedBy?.equals(APPROVER)).toBe(true);
    expect(student.decidedAt).toEqual(LATER);
    expect(student.updatedAt).toEqual(LATER);
    expect(student.createdAt).toEqual(NOW);
  });

  it.each(["approve", "reject"] as const)("refuses to approve an already decided student (first: %s)", (first) => {
    const student = makeStudent();
    if (first === "approve") student.approve(APPROVER, NOW);
    else student.reject(APPROVER, "motivo", NOW);

    expect(() => student.approve(APPROVER, LATER)).toThrow(InvalidStatusTransitionError);
  });
});

describe("Student.reject", () => {
  it("moves PENDING to REJECTED with a trimmed reason", () => {
    const student = makeStudent();

    student.reject(APPROVER, "  Dados não conferem  ", LATER);

    expect(student.approvalStatus).toBe(ApprovalStatus.REJECTED);
    expect(student.rejectionReason).toBe("Dados não conferem");
    expect(student.decidedBy?.equals(APPROVER)).toBe(true);
    expect(student.decidedAt).toEqual(LATER);
  });

  it.each(["", "   "])("requires a reason (%p)", (reason) => {
    const student = makeStudent();

    expect(() => student.reject(APPROVER, reason, LATER)).toThrow(InvalidStudentError);
    expect(student.approvalStatus).toBe(ApprovalStatus.PENDING);
  });

  it.each(["approve", "reject"] as const)("refuses to reject an already decided student (first: %s)", (first) => {
    const student = makeStudent();
    if (first === "approve") student.approve(APPROVER, NOW);
    else student.reject(APPROVER, "motivo", NOW);

    expect(() => student.reject(APPROVER, "outro", LATER)).toThrow(InvalidStatusTransitionError);
  });
});

describe("Student.restore and copies", () => {
  it("rebuilds any state without throwing", () => {
    const id = new UniqueEntityId();
    const student = Student.restore(
      {
        birthDate: day("1990-01-01"),
        educationLevel: EducationLevel.OTHER,
        schoolName: "x",
        schoolSituation: SchoolSituation.FINISHED,
        schoolType: null,
        approvalStatus: ApprovalStatus.REJECTED,
        decidedBy: APPROVER,
        decidedAt: NOW,
        rejectionReason: "motivo",
        emergencyContact: EmergencyContact.create({
          name: "Maria",
          relationship: "Mãe",
          phone: "81999998888",
          isGuardian: true,
        }),
        createdAt: NOW,
        updatedAt: NOW,
      },
      id,
    );

    expect(student.id.equals(id)).toBe(true);
    expect(student.approvalStatus).toBe(ApprovalStatus.REJECTED);
    expect(student.emergencyContact.name).toBe("Maria");
  });

  it("returns copies of the dates", () => {
    const student = makeStudent();

    student.birthDate.setFullYear(1900);
    student.createdAt.setFullYear(1900);

    expect(student.birthDate).toEqual(DEFAULT_BIRTH_DATE);
    expect(student.createdAt).toEqual(NOW);
  });
});

describe("Student.toJSON", () => {
  it("includes the emergency contact without internal props", () => {
    const json = JSON.parse(JSON.stringify(makeStudent()));

    expect(json.emergencyContact).toEqual({
      name: "Maria da Silva",
      relationship: "Mãe",
      phone: "81999998888",
      isGuardian: true,
    });
  });
});

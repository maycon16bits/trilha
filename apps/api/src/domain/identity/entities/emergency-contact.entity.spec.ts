import { InvalidEmergencyContactError } from "../../errors";
import { UniqueEntityId } from "../../shared/unique-entity-id";
import { CreateEmergencyContactInput, EmergencyContact } from "./emergency-contact.entity";

const validInput = (overrides: Partial<CreateEmergencyContactInput> = {}): CreateEmergencyContactInput => ({
  name: "Maria da Silva",
  relationship: "Mãe",
  phone: "81999998888",
  isGuardian: true,
  ...overrides,
});

describe("EmergencyContact.create", () => {
  it("creates a contact with the given data", () => {
    const contact = EmergencyContact.create(validInput());

    expect(contact.name).toBe("Maria da Silva");
    expect(contact.relationship).toBe("Mãe");
    expect(contact.phone).toBe("81999998888");
    expect(contact.isGuardian).toBe(true);
  });

  it("generates a new id for each contact", () => {
    const a = EmergencyContact.create(validInput());
    const b = EmergencyContact.create(validInput());

    expect(a.id.equals(b.id)).toBe(false);
  });

  it("keeps isGuardian as informed, true or false", () => {
    expect(EmergencyContact.create(validInput({ isGuardian: true })).isGuardian).toBe(true);
    expect(EmergencyContact.create(validInput({ isGuardian: false })).isGuardian).toBe(false);
  });

  it("trims name, relationship and phone", () => {
    const contact = EmergencyContact.create(
      validInput({ name: "  Maria  ", relationship: "  Mãe  ", phone: "  81999998888  " }),
    );

    expect(contact.name).toBe("Maria");
    expect(contact.relationship).toBe("Mãe");
    expect(contact.phone).toBe("81999998888");
  });

  describe.each([
    ["name", 150],
    ["relationship", 50],
    ["phone", 20],
  ] as const)("field %s", (field, max) => {
    it("rejects empty and blank values", () => {
      expect(() => EmergencyContact.create(validInput({ [field]: "" }))).toThrow(InvalidEmergencyContactError);
      expect(() => EmergencyContact.create(validInput({ [field]: "   " }))).toThrow(InvalidEmergencyContactError);
    });

    it(`accepts ${max} characters and rejects ${max + 1}`, () => {
      expect(() => EmergencyContact.create(validInput({ [field]: "a".repeat(max) }))).not.toThrow();
      expect(() => EmergencyContact.create(validInput({ [field]: "a".repeat(max + 1) }))).toThrow(
        InvalidEmergencyContactError,
      );
    });

    it("counts the length after trimming", () => {
      const padded = `  ${"a".repeat(max)}  `;

      expect(() => EmergencyContact.create(validInput({ [field]: padded }))).not.toThrow();
    });
  });

  it("names the invalid field in the error message", () => {
    expect(() => EmergencyContact.create(validInput({ name: "" }))).toThrow(/nome/);
    expect(() => EmergencyContact.create(validInput({ relationship: "" }))).toThrow(/parentesco/);
    expect(() => EmergencyContact.create(validInput({ phone: "" }))).toThrow(/contato/);
  });
});

describe("EmergencyContact.restore", () => {
  it("keeps the given id", () => {
    const id = new UniqueEntityId();

    const contact = EmergencyContact.restore(
      { name: "Maria", relationship: "Mãe", phone: "81999998888", isGuardian: true },
      id,
    );

    expect(contact.id.equals(id)).toBe(true);
  });

  it("does not revalidate data that already came from the database", () => {
    const contact = EmergencyContact.restore(
      { name: "", relationship: "Mãe", phone: "81999998888", isGuardian: false },
      new UniqueEntityId(),
    );

    expect(contact.name).toBe("");
  });
});

describe("EmergencyContact.toJSON", () => {
  it("exposes only the public fields, without internal props", () => {
    const contact = EmergencyContact.create(validInput());

    const json = JSON.parse(JSON.stringify(contact));

    expect(json).toEqual({
      name: "Maria da Silva",
      relationship: "Mãe",
      phone: "81999998888",
      isGuardian: true,
    });
  });
});

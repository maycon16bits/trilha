import { InvalidEmergencyContactError } from "../../errors";
import { BaseEntity } from "../../shared/base-entity";
import { UniqueEntityId } from "../../shared/unique-entity-id";
import { Phone } from "../value-objects";

export interface EmergencyContactProps {
  name: string;
  relationship: string;
  phone: Phone;
  isGuardian: boolean;
}

export interface CreateEmergencyContactInput {
  name: string;
  relationship: string;
  phone: string;
  isGuardian: boolean;
}

export class EmergencyContact extends BaseEntity<EmergencyContactProps> {
  private static readonly NAME_MAX_LENGTH = 150;
  private static readonly RELATIONSHIP_MAX_LENGTH = 50;

  private constructor(props: EmergencyContactProps, id?: UniqueEntityId) {
    super(props, id);
  }

  static create(input: CreateEmergencyContactInput, id?: UniqueEntityId): EmergencyContact {
    return new EmergencyContact(
      {
        name: EmergencyContact.required("nome", input.name, EmergencyContact.NAME_MAX_LENGTH),
        phone: Phone.create(input.phone),
        relationship: EmergencyContact.required(
          "parentesco",
          input.relationship,
          EmergencyContact.RELATIONSHIP_MAX_LENGTH,
        ),
        isGuardian: input.isGuardian,
      },
      id,
    );
  }

  static restore(props: EmergencyContactProps, id: UniqueEntityId): EmergencyContact {
    return new EmergencyContact(props, id);
  }

  get name(): string {
    return this.props.name;
  }

  get relationship(): string {
    return this.props.relationship;
  }

  get phone(): Phone {
    return this.props.phone;
  }

  get isGuardian(): boolean {
    return this.props.isGuardian;
  }

  toJSON() {
    return {
      name: this.props.name,
      relationship: this.props.relationship,
      phone: this.props.phone.value,
      isGuardian: this.props.isGuardian,
    };
  }

  private static required(label: string, value: string, max: number): string {
    const trimmed = value.trim();
    if (trimmed.length === 0 || trimmed.length > max) {
      throw new InvalidEmergencyContactError(`O campo ${label} do contato deve ter entre 1 e ${max} caracteres`);
    }
    return trimmed;
  }
}

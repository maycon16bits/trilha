import { randomUUID } from "node:crypto";
import { BadRequestError } from "../errors/bad-request.error";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export class UniqueEntityId {
  private value: string;

  toString() {
    return this.value.toString();
  }

  equals(other: UniqueEntityId): boolean {
    return this.value === other.value;
  }

  constructor(value?: string) {
    if (value !== undefined && (typeof value !== "string" || value.length !== 36 || !UUID_PATTERN.test(value))) {
      throw new BadRequestError("UniqueEntityId requires a valid UUID");
    }

    this.value = value ?? randomUUID();
  }
}

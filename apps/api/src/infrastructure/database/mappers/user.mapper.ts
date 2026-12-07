import { InvalidUserError } from "../../../domain/errors/invalid-user.error";
import type { User as UserRow } from "../../../generated/prisma/client";
import { User } from "../../../domain/identity/entities/user.entity";
import { UserRole, UserStatus } from "../../../domain/identity/enums";
import { Email, Phone } from "../../../domain/identity/value-objects";
import { UniqueEntityId } from "../../../domain/shared/unique-entity-id";

export function userToRow(user: User): UserRow {
  return {
    ...user.toJSON(),
    passwordHash: user.passwordHash,
  };
}

export function userFromRow(row: UserRow): User {
  if (row.phone === null) {
    throw new InvalidUserError("Phone is required to restore a user");
  }

  return User.restore(
    {
      ...row,
      email: Email.create(row.email),
      phone: Phone.create(row.phone),
      role: UserRole[row.role],
      status: UserStatus[row.status],
    },
    new UniqueEntityId(row.id),
  );
}

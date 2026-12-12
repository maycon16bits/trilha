import { stdin, stdout } from "node:process";
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { BaseError } from "../domain/errors/base.error";
import { StaffProfile } from "../domain/identity/entities/staff-profile.entity";
import { User } from "../domain/identity/entities/user.entity";
import { UserRole } from "../domain/identity/enums";
import { ValidatePasswordService } from "../domain/shared/services/validate-password.service";
import { Prisma } from "../generated/prisma/client";
import { userToRow } from "../infrastructure/database/mappers/user.mapper";
import { createPrismaClient } from "../infrastructure/database/prisma";
import { CryptoService } from "../infrastructure/security/crypto.service";

class CoordinatorCliError extends Error {}

async function main() {
  if (!stdin.isTTY || !stdout.isTTY) {
    throw new CoordinatorCliError("Execute o comando em um terminal interativo.");
  }

  const databaseUrl = process.env.DATABASE_URL;
  const database = URL.parse(databaseUrl ?? "");
  if (!databaseUrl || !database?.hostname || !["postgresql:", "postgres:"].includes(database.protocol)) {
    throw new CoordinatorCliError("Configure uma DATABASE_URL válida do PostgreSQL.");
  }

  let hideInput = false;
  const output = new Writable({
    write(chunk, _encoding, callback) {
      if (hideInput) callback();
      else stdout.write(chunk, callback);
    },
  });
  const terminal = createInterface({ input: stdin, output, terminal: true, historySize: 0 });
  const cancellation = new AbortController();
  terminal.once("close", () => cancellation.abort());
  terminal.once("SIGINT", () => terminal.close());

  async function ask(prompt: string, hidden = false) {
    hideInput = hidden;
    if (hidden) stdout.write(prompt);
    try {
      return await terminal.question(hidden ? "" : prompt, { signal: cancellation.signal });
    } finally {
      hideInput = false;
      if (hidden) stdout.write("\n");
    }
  }

  let user: User;
  try {
    console.log(`Banco de destino: ${database.host}${database.pathname}`);
    const name = await ask("Nome: ");
    const email = await ask("E-mail: ");
    const phone = await ask("Telefone com DDD: ");
    const password = await ask("Senha: ", true);
    const confirmation = await ask("Confirme a senha: ", true);
    if (password !== confirmation) throw new CoordinatorCliError("As senhas não coincidem.");

    ValidatePasswordService.validate(password);
    const passwordHash = await new CryptoService().hashPassword(password);
    user = User.create({ name, email, phone, passwordHash, role: UserRole.COORDINATOR }, new Date());

    const answer = await ask(`Criar coordenador com o e-mail ${user.email.value}? [s/N] `);
    if (answer.trim().toLowerCase() !== "s") {
      console.log("Cadastro cancelado.");
      return;
    }
  } finally {
    terminal.close();
  }

  const profile = StaffProfile.create({ userId: user.id }, user.createdAt);
  const { id, ...profileData } = profile.toJSON();
  const prisma = createPrismaClient(databaseUrl);
  try {
    await prisma.user.create({ data: { ...userToRow(user), staffProfile: { create: profileData } } });
    console.log(`Coordenador criado. ID: ${id}`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  process.exitCode = 1;
  if (error instanceof Error && error.name === "AbortError") {
    console.error("Cadastro cancelado.");
    process.exitCode = 130;
  } else if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
    console.error("Já existe uma conta com esse e-mail.");
  } else if (error instanceof BaseError || error instanceof CoordinatorCliError) {
    console.error(error.message);
  } else {
    console.error("Falha ao cadastrar o coordenador. Confira a conexão e as migrations do banco.");
  }
});

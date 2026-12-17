import "reflect-metadata";
import { createHash } from "node:crypto";
import { plainToInstance } from "class-transformer";
import { IsInt, IsNotEmpty, IsString, Matches, Max, Min, validateSync } from "class-validator";

export class Env {
  @IsInt()
  @Min(1)
  @Max(65535)
  PORT: number = 3000;

  @IsString()
  @IsNotEmpty()
  DATABASE_URL!: string;

  @Matches(/^[0-9a-f]{64}$/i, { message: "JWT_SECRET deve conter 64 caracteres hexadecimais" })
  JWT_SECRET!: string;
}

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const env = plainToInstance(Env, source, { enableImplicitConversion: true });
  const errors = validateSync(env);

  if (errors.length > 0) {
    const details = errors
      .map((error) => `- ${error.property}: ${Object.values(error.constraints ?? {}).join(", ")}`)
      .join("\n");
    throw new Error(`Variáveis de ambiente inválidas:\n${details}`);
  }

  // Reject the signing key previously committed in .env.example, including uppercase variants.
  const fingerprint = createHash("sha256").update(Buffer.from(env.JWT_SECRET, "hex")).digest("hex");
  if (
    fingerprint === "93731cf929460917cb844c3646d4464476ea7cc38504cbe031a1ef3a7dad98a4" ||
    /^(.)\1+$/i.test(env.JWT_SECRET)
  ) {
    throw new Error("JWT_SECRET inseguro. Gere uma nova chave com openssl rand -hex 32.");
  }
  return env;
}

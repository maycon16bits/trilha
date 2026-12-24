import type { Request } from "express";
import { BadRequestError } from "../domain/errors/bad-request.error";

export function readQueryString(query: Request["query"], name: string): string | undefined {
  const value = query[name];
  if (value === undefined || typeof value === "string") return value;
  throw new BadRequestError(`Informe apenas um valor para ${name}`);
}

export function readQueryInteger(query: Request["query"], name: string): number | undefined {
  const value = readQueryString(query, name);
  if (value === undefined) return undefined;
  if (!/^\d+$/.test(value)) throw new BadRequestError(`Informe um número inteiro para ${name}`);
  return Number(value);
}

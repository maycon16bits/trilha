"use server";

import { redirect, RedirectType } from "next/navigation";
import type { InvitationKind } from "../_coordinator/invitations";
import { apiRequest } from "../api";

export type RegistrationState = { error?: string; unavailable?: boolean };

export type InvitationContacts =
  | { status: "ready"; email: string; phone: string }
  | { status: "unavailable" | "rate-limited" | "error" };

function validToken(token: unknown): token is string {
  return typeof token === "string" && token.length > 0 && token.length <= 256 && !/\s/.test(token);
}

export async function getInvitationContacts(kind: InvitationKind, token: string): Promise<InvitationContacts> {
  if (kind !== "teacher" && kind !== "student") return { status: "unavailable" };
  if (!validToken(token)) return { status: "unavailable" };

  const path = kind === "teacher" ? "/teacher-invitations/contacts" : "/invitations/contacts";
  const response = await apiRequest(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token }),
  });
  if (response?.status === 400) return { status: "unavailable" };
  if (response?.status === 429) return { status: "rate-limited" };

  const data = response?.status === 200 ? await response.json().catch(() => null) : null;
  if (typeof data?.email !== "string" || !data.email.trim() || typeof data.phone !== "string" || !data.phone.trim()) {
    return { status: "error" };
  }
  return { status: "ready", email: data.email, phone: data.phone };
}

function readText(form: FormData, key: string) {
  const value = form.get(key);
  return typeof value === "string" ? value : "";
}

type Credentials = { token: string; name: string; password: string };

function readCredentials(form: FormData): Credentials | { error: string; unavailable?: boolean } {
  const token = readText(form, "token");
  if (!validToken(token)) {
    return { error: "O link de convite é inválido. Solicite um novo à coordenação.", unavailable: true };
  }

  const name = readText(form, "name").trim();
  if (!name || name.length > 150) return { error: "Informe seu nome completo com até 150 caracteres." };

  const password = readText(form, "password");
  if (!/^(?=.*[A-Za-z])(?=.*\d)\S{8,72}$/.test(password)) {
    return { error: "A senha deve ter de 8 a 72 caracteres, com letras e números, sem espaços." };
  }
  return { token, name, password };
}

export async function registerTeacher(_: RegistrationState, form: FormData): Promise<RegistrationState> {
  const credentials = readCredentials(form);
  if ("error" in credentials) return credentials;

  // Os contatos e o papel são definidos pelo convite. O aceite docente só recebe estes três campos.
  const { token, name, password } = credentials;
  const response = await apiRequest("/teacher-invitations/accept", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token, name, password }),
  });
  const data = await response?.json().catch(() => null);
  if (
    response?.status !== 201 || typeof data?.userId !== "string" || !data.userId ||
    data.role !== "TEACHER" || data.status !== "ACTIVE"
  ) {
    return registrationError("teacher", response?.status, data?.error?.code);
  }

  redirect("/?area=teacher&registration=completed", RedirectType.replace);
}

export async function registerStudent(_: RegistrationState, form: FormData): Promise<RegistrationState> {
  const credentials = readCredentials(form);
  if ("error" in credentials) return credentials;
  if (credentials.password !== readText(form, "passwordConfirmation")) {
    return { error: "As senhas informadas não coincidem." };
  }

  // E-mail, telefone e papel da conta vêm exclusivamente do convite validado pela API.
  const body = {
    ...credentials,
    birthDate: readText(form, "birthDate"),
    educationLevel: readText(form, "educationLevel"),
    schoolName: readText(form, "schoolName").trim(),
    schoolSituation: readText(form, "schoolSituation"),
    schoolType: readText(form, "schoolType") || null,
    emergencyContact: {
      name: readText(form, "emergencyContact.name").trim(),
      relationship: readText(form, "emergencyContact.relationship").trim(),
      phone: readText(form, "emergencyContact.phone").trim(),
      isGuardian: readText(form, "emergencyContact.isGuardian") === "on",
    },
  };

  if (
    !body.birthDate || !body.educationLevel || !body.schoolName || !body.schoolSituation ||
    !body.emergencyContact.name || !body.emergencyContact.relationship || !body.emergencyContact.phone
  ) {
    return { error: "Preencha todos os campos obrigatórios." };
  }
  if (!/^[+() .0-9-]+$/.test(body.emergencyContact.phone) ||
    !/^(?:55)?[1-9]{2}9?\d{8}$/.test(body.emergencyContact.phone.replace(/\D/g, ""))) {
    return { error: "Confira o telefone do contato de emergência e inclua o DDD." };
  }

  const response = await apiRequest("/invitations/accept", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await response?.json().catch(() => null);
  if (response?.status !== 201 || typeof data?.userId !== "string" || data.approvalStatus !== "PENDING") {
    return registrationError("student", response?.status, data?.error?.code);
  }

  redirect("/?registration=completed", RedirectType.replace);
}

function registrationError(kind: InvitationKind, status: number | undefined, code: unknown): RegistrationState {
  if (code === "INVALID_INVITATION") {
    return { error: "O convite é inválido. Solicite um novo à coordenação.", unavailable: true };
  }
  if (code === "INVITATION_ALREADY_USED") {
    return { error: "Este convite já foi utilizado. Entre com o e-mail do convite e sua senha.", unavailable: true };
  }
  if (code === "USER_EMAIL_ALREADY_EXISTS") {
    return { error: "Já existe uma conta com este e-mail. Tente entrar ou fale com a coordenação.", unavailable: true };
  }
  if (status === 410) {
    return {
      error: code === "INVITATION_REVOKED"
        ? "O convite foi cancelado. Entre em contato com a coordenação."
        : "O convite expirou. Solicite um novo à coordenação.",
      unavailable: true,
    };
  }
  if (status === 409) {
    return { error: "Não foi possível utilizar o convite. Se o cadastro já foi concluído, tente fazer login.", unavailable: true };
  }
  if (status === 429) {
    return { error: "Muitas tentativas. Aguarde um pouco e tente novamente." };
  }
  if (status === 400) {
    if (code === "WEAK_PASSWORD") return { error: "Confira os requisitos da senha." };
    if (kind === "teacher") return { error: "Confira o nome e a senha informados." };
    if (code === "INVALID_PHONE") return { error: "Confira o telefone do contato de emergência." };
    if (code === "INVALID_STUDENT") return { error: "Confira a data de nascimento e os dados escolares." };
    return { error: "Confira os dados informados no formulário." };
  }
  return { error: "Não foi possível confirmar o cadastro. Tente fazer login antes de reenviar o formulário." };
}

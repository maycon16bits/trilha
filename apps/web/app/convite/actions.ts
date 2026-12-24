"use server";

import { redirect, RedirectType } from "next/navigation";
import { apiRequest } from "../api";

export type RegistrationState = { error?: string; unavailable?: boolean };

export type InvitationContacts =
  | { status: "ready"; email: string; phone: string }
  | { status: "unavailable" | "rate-limited" | "error" };

export async function getInvitationContacts(token: string): Promise<InvitationContacts> {
  if (typeof token !== "string" || !token || token.length > 256 || /\s/.test(token)) {
    return { status: "unavailable" };
  }

  const response = await apiRequest("/invitations/contacts", {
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

export async function registerStudent(_: RegistrationState, form: FormData): Promise<RegistrationState> {
  const token = readText(form, "token");
  if (!token || token.length > 256) {
    return { error: "O link de convite é inválido. Solicite um novo à coordenação.", unavailable: true };
  }

  const password = readText(form, "password");
  if (!/^(?=.*[A-Za-z])(?=.*\d)\S{8,72}$/.test(password)) {
    return { error: "A senha deve ter de 8 a 72 caracteres, com letras e números, sem espaços." };
  }
  if (password !== readText(form, "passwordConfirmation")) {
    return { error: "As senhas informadas não coincidem." };
  }

  // E-mail, telefone e papel da conta vêm exclusivamente do convite validado pela API.
  const body = {
    token,
    password,
    name: readText(form, "name").trim(),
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
    !body.name || !body.birthDate || !body.educationLevel || !body.schoolName || !body.schoolSituation ||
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
  const code = data?.error?.code;

  if (code === "INVALID_INVITATION") {
    return { error: "O convite é inválido. Solicite um novo à coordenação.", unavailable: true };
  }
  if (code === "INVITATION_ALREADY_USED" || code === "USER_EMAIL_ALREADY_EXISTS") {
    return { error: "Este convite já foi utilizado ou o e-mail já possui uma conta. Acesse o login.", unavailable: true };
  }
  if (response?.status === 410) {
    return {
      error: code === "INVITATION_REVOKED"
        ? "O convite foi cancelado. Entre em contato com a coordenação."
        : "O convite expirou. Solicite um novo à coordenação.",
      unavailable: true,
    };
  }
  if (response?.status === 409) {
    return { error: "Não foi possível utilizar o convite. Se o cadastro já foi concluído, tente fazer login.", unavailable: true };
  }
  if (response?.status === 429) {
    return { error: "Muitas tentativas. Aguarde um pouco e tente novamente." };
  }
  if (response?.status === 400) {
    if (code === "INVALID_PHONE") return { error: "Confira o telefone do contato de emergência." };
    if (code === "WEAK_PASSWORD") return { error: "Confira os requisitos da senha." };
    if (code === "INVALID_STUDENT") return { error: "Confira a data de nascimento e os dados escolares." };
    return { error: "Confira os dados informados no formulário." };
  }
  if (response?.status !== 201 || typeof data?.userId !== "string" || data.approvalStatus !== "PENDING") {
    return { error: "Não foi possível confirmar o cadastro. Tente fazer login antes de reenviar o formulário." };
  }

  redirect("/?cadastro=concluido", RedirectType.replace);
}

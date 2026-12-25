"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { apiRequest, readSessionClaims, sessionCookie } from "./api";

type LoginState = { error?: string };

const home = {
  COORDINATOR: "/student-applications",
  TEACHER: "/teacher",
  STUDENT: "/student",
} as const;

export async function login(_: LoginState, form: FormData): Promise<LoginState> {
  const email = String(form.get("email") ?? "").trim();
  const password = String(form.get("password") ?? "");
  const role = form.get("role");

  if (!email || !password || (role !== "COORDINATOR" && role !== "STUDENT" && role !== "TEACHER")) {
    return { error: "Informe seu e-mail e sua senha." };
  }

  const response = await apiRequest("/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });

  if (response?.status === 429) {
    return { error: "Muitas tentativas. Aguarde um pouco antes de tentar novamente." };
  }
  if (response?.status === 400 || response?.status === 401) {
    return { error: "E-mail ou senha inválidos, ou conta inativa." };
  }
  if (!response?.ok) {
    return { error: "O login está indisponível. Tente novamente em instantes." };
  }

  const result = await response.json().catch(() => null);
  const accessToken: unknown = result?.accessToken;
  const claims = typeof accessToken === "string" ? readSessionClaims(accessToken) : null;
  if (typeof accessToken !== "string" || !claims) {
    return { error: "A API retornou uma resposta de login inválida." };
  }

  if (claims.role !== role) {
    await revoke(accessToken);
    return { error: "Esta conta não pertence à área selecionada." };
  }
  const maxAge = Math.min(900, Math.floor((claims.expiresAt - Date.now()) / 1000));
  if (!Number.isFinite(maxAge) || maxAge <= 0) {
    return { error: "A sessão expirou. Entre novamente." };
  }

  const store = await cookies();
  const previous = store.get(sessionCookie)?.value;
  if (previous) await revoke(previous);
  store.set(sessionCookie, accessToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge,
  });
  redirect(home[role]);
}

async function revoke(token: string) {
  return apiRequest("/auth/logout", {
    method: "POST",
    headers: { Authorization: "Bearer " + token },
  });
}

export async function logout() {
  const store = await cookies();
  const token = store.get(sessionCookie)?.value;
  const teacher = token && readSessionClaims(token)?.role === "TEACHER";
  const response = token ? await revoke(token) : null;
  store.delete(sessionCookie);
  if (token && !response?.ok && response?.status !== 401) {
    redirect(teacher ? "/?area=teacher&session=disconnected" : "/?session=disconnected");
  }
  redirect(teacher ? "/?area=teacher" : "/");
}

"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { apiRequest, sessionCookie } from "./api";

type LoginState = { error?: string; success?: string };

export async function login(_: LoginState, form: FormData): Promise<LoginState> {
  const email = String(form.get("email") ?? "").trim();
  const password = String(form.get("password") ?? "");
  const role = form.get("role");

  if (!email || !password || (role !== "COORDINATOR" && role !== "STUDENT")) {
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

  let accessToken: string;
  let claims: { role?: string; exp?: number };
  try {
    const result = await response.json();
    if (typeof result.accessToken !== "string") throw new Error("Token ausente");
    accessToken = result.accessToken;
    const payload = accessToken.split(".")[1];
    claims = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  } catch {
    return { error: "A API retornou uma resposta de login inválida." };
  }

  // O papel orienta a interface. A API valida o JWT ao servir a listagem.
  if (claims.role !== role) {
    await revoke(accessToken);
    return { error: "Esta conta não pertence à área selecionada." };
  }
  const maxAge = Math.min(900, Math.floor((claims.exp ?? 0) - Date.now() / 1000));
  if (!Number.isFinite(maxAge) || maxAge <= 0) {
    return { error: "A sessão expirou. Entre novamente." };
  }

  const store = await cookies();
  const previous = store.get(sessionCookie)?.value;
  if (previous) await revoke(previous);
  if (role === "STUDENT") {
    await revoke(accessToken);
    store.delete(sessionCookie);
    return { success: "Login realizado. A área do aluno estará disponível em uma próxima etapa." };
  }

  store.set(sessionCookie, accessToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge,
  });
  redirect("/candidaturas");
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
  const response = token ? await revoke(token) : null;
  store.delete(sessionCookie);
  if (token && !response?.ok && response?.status !== 401) redirect("/?sessao=desconectada");
  redirect("/");
}

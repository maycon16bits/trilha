import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { apiRequest, readSessionClaims, sessionCookie } from "../api";

export type TeacherProfile = { name: string; email: string; phone: string };
export type TeacherSession = { remainingMs: number } & (
  | { profile: TeacherProfile; error?: never }
  | { profile?: never; error: string }
);

const expiredLogin = "/?area=professor&sessao=expirada";
const invalidLogin = "/?area=professor&sessao=invalida";

export async function getTeacherSession(): Promise<TeacherSession> {
  const token = (await cookies()).get(sessionCookie)?.value;
  if (!token) redirect(expiredLogin);

  const claims = readSessionClaims(token);
  if (!claims || claims.role !== "TEACHER") redirect(invalidLogin);
  if (claims.expiresAt <= Date.now()) redirect(expiredLogin);

  const response = await apiRequest("/teachers/me", {
    headers: { Authorization: "Bearer " + token },
  });
  if (response?.status === 401 || response?.status === 403) redirect(invalidLogin);

  const data = response?.ok ? await response.json().catch(() => null) : null;
  const remainingMs = claims.expiresAt - Date.now();
  if (remainingMs <= 0) redirect(expiredLogin);
  if (response?.status === 404) {
    return { remainingMs, error: "Seu perfil docente não foi encontrado. Entre em contato com a coordenação." };
  }
  if (data && (data.role !== "TEACHER" || data.userId !== claims.userId)) redirect(invalidLogin);
  if (
    !data ||
    typeof data.name !== "string" || !data.name.trim() ||
    typeof data.email !== "string" || !data.email.trim() ||
    typeof data.phone !== "string" || !data.phone.trim()
  ) {
    return { remainingMs, error: "Não foi possível carregar seu perfil. Tente novamente em instantes." };
  }
  return { remainingMs, profile: { name: data.name, email: data.email, phone: data.phone } };
}

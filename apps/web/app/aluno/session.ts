import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { apiRequest, sessionCookie } from "../api";

export async function studentRequest(path: string, options: RequestInit = {}) {
  const token = (await cookies()).get(sessionCookie)?.value;
  if (!token) redirect("/?sessao=invalida&area=aluno");

  const response = await apiRequest(path, {
    ...options,
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
    },
  });

  if (response?.status === 401 || response?.status === 403) {
    redirect("/?sessao=invalida&area=aluno");
  }
  return response;
}

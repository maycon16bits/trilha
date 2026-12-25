import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { apiRequest, sessionCookie } from "../api";

export async function coordinatorRequest(path: string, options: RequestInit = {}) {
  const token = (await cookies()).get(sessionCookie)?.value;
  if (!token) redirect("/?session=invalid");

  const response = await apiRequest(path, {
    ...options,
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
  });
  if (response?.status === 401) redirect("/?session=invalid");
  return response;
}

export function validId(id: unknown): id is string {
  return typeof id === "string" && /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(id);
}

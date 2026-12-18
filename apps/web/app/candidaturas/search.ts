"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { apiRequest, sessionCookie } from "../api";
import { applicationQuery, statuses, type ApplicationFilters } from "./filters";

export type ApplicationItem = {
  studentId: string | null;
  invitationId: string | null;
  name: string | null;
  email: string;
  status: keyof typeof statuses;
  submittedAt: string | null;
  invitedAt: string | null;
  invitationExpiresAt: string | null;
  correction: { requestedAt: string; expiresAt: string; completedAt: string | null } | null;
};

type CandidateList = {
  items: ApplicationItem[];
  pagination: { page: number; total: number; totalPages: number };
};

export async function searchApplications(input: ApplicationFilters) {
  const token = (await cookies()).get(sessionCookie)?.value;
  if (!token) redirect("/?sessao=invalida");

  const search = typeof input.search === "string" ? input.search.trim().slice(0, 254) : "";
  const status = typeof input.status === "string" && Object.hasOwn(statuses, input.status) ? input.status : "";
  let page = Number.isSafeInteger(input.page) && input.page > 0 ? input.page : 1;

  async function fetchPage(): Promise<CandidateList | null> {
    const query = applicationQuery({ page, status });
    const path = search ? "/student-applications/search" : "/student-applications";
    const response = await apiRequest(path + "?" + query, {
      method: search ? "POST" : "GET",
      headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
      body: search ? JSON.stringify({ search }) : undefined,
    });
    if (response?.status === 401 || response?.status === 403) redirect("/?sessao=invalida");
    return response?.ok ? response.json().catch(() => null) : null;
  }

  let result = await fetchPage();
  if (result && page > Math.max(1, result.pagination.totalPages)) {
    page = Math.max(1, result.pagination.totalPages);
    result = await fetchPage();
  }
  return { result, filters: { search, status, page } };
}

import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import type { InvitationSummary } from "../_coordinator/invitations";
import { readInvitationSummary } from "../_coordinator/read-invitation";
import { coordinatorRequest } from "../_coordinator/request";
import { CoordinatorShell } from "../_coordinator/shell";
import { TeacherInvitations } from "./teacher-invitations";
import "./teacher-invitations.css";

export const metadata: Metadata = { title: "Convites docentes | Trilha" };

async function InvitationList() {
  // A API pagina por situação, sem busca por e-mail. A busca local usa os resumos de todas as páginas.
  const invitations = new Map<string, InvitationSummary>();
  let pages = 1;
  for (let page = 1; page <= pages; page++) {
    const response = await coordinatorRequest(`/teacher-invitations?page=${page}&limit=100`);
    if (response?.status === 403) redirect("/?session=invalid");
    if (response?.status === 429) {
      return <TeacherInvitations error="Muitas consultas. Aguarde um minuto antes de tentar novamente." />;
    }

    const data = response?.ok ? await response.json().catch(() => null) : null;
    const pagination = data?.pagination;
    if (
      !Array.isArray(data?.items) || pagination?.page !== page ||
      !Number.isSafeInteger(pagination.totalPages) || pagination.totalPages < 0
    ) {
      return <TeacherInvitations error="Não foi possível carregar os convites docentes." />;
    }
    if (page === 1) pages = pagination.totalPages;
    for (const item of data.items) {
      const summary = readInvitationSummary(item, "teacher");
      if (!summary) return <TeacherInvitations error="A API retornou um convite inválido." />;
      invitations.set(summary.invitationId, summary);
    }
  }
  return <TeacherInvitations items={[...invitations.values()]} />;
}

export default function TeacherInvitationsPage() {
  return (
    <CoordinatorShell active="/teacher-invitations">
      <Suspense fallback={<p className="notice" role="status">Carregando convites docentes…</p>}>
        <InvitationList />
      </Suspense>
    </CoordinatorShell>
  );
}

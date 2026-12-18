import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { logout } from "../actions";
import { apiRequest, sessionCookie } from "../api";
import { Brand } from "../brand";
import { ApplicationStatus, type MyApplication } from "./application-status";
import { RefreshStatus } from "./refresh-status";

export default async function StudentPage() {
  const token = (await cookies()).get(sessionCookie)?.value;
  if (!token) redirect("/?sessao=invalida");

  const response = await apiRequest("/student-applications/me", {
    headers: { Authorization: "Bearer " + token },
  });
  if (response?.status === 401 || response?.status === 403) redirect("/?sessao=invalida");
  const application: MyApplication | null = response?.ok ? await response.json().catch(() => null) : null;

  return (
    <div className="student-layout">
      <header className="student-header">
        <Brand />
        <form action={logout}><button>Sair</button></form>
      </header>
      <main className="student-main">
        <p className="overline">Área do aluno</p>
        <h1>Minha candidatura</h1>
        <p className="intro">Acompanhe a situação da sua inscrição no processo seletivo.</p>
        <section className="panel student-panel" aria-label="Situação da candidatura">
          {application ? <ApplicationStatus application={application} /> : (
            <p className="notice error" role="alert">
              {response?.status === 404
                ? "Não encontramos uma candidatura vinculada à sua conta. Entre em contato com a coordenação."
                : "Não foi possível consultar sua candidatura. Tente novamente."}
            </p>
          )}
          <div className="student-panel-actions"><RefreshStatus /></div>
        </section>
      </main>
    </div>
  );
}

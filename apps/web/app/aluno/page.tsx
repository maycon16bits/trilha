import { ApplicationStatus, type MyApplication } from "./application-status";
import { RefreshStatus } from "./refresh-status";
import { studentRequest } from "./session";

export default async function StudentPage() {
  const response = await studentRequest("/student-applications/me");
  const application: MyApplication | null = response?.ok ? await response.json().catch(() => null) : null;
  const approved = application?.approvalStatus === "APPROVED" && application.status === "APPROVED";

  return (
    <main className="student-main">
      <p className="overline">Área do aluno</p>
      <h1>{approved ? "Início" : "Minha candidatura"}</h1>
      {!approved && <p className="intro">Acompanhe a situação da sua inscrição no processo seletivo.</p>}
      <section className={`panel student-panel${approved ? " student-home-panel" : ""}`} aria-label={approved ? "Início do aluno" : "Situação da candidatura"}>
        {application ? <ApplicationStatus application={application} /> : (
          <p className="notice error" role="alert">
            {response?.status === 404
              ? "Não encontramos uma candidatura vinculada à sua conta. Entre em contato com a coordenação."
              : "Não foi possível consultar sua candidatura. Tente novamente."}
          </p>
        )}
        {!approved && <div className="student-panel-actions"><RefreshStatus /></div>}
      </section>
    </main>
  );
}

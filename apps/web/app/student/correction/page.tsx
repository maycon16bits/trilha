import Link from "next/link";
import { redirect } from "next/navigation";
import { RefreshStatus } from "../refresh-status";
import { studentRequest } from "../session";
import { readCorrectionForm } from "./correction";
import { CorrectionForm } from "./correction-form";

const dateFormat = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Recife",
});

export default async function CorrectionPage() {
  const response = await studentRequest("/student-applications/correction/form");
  if (response?.status === 410) redirect("/student");

  const correction = response?.ok ? readCorrectionForm(await response.json().catch(() => null)) : null;
  if (correction && Date.parse(correction.expiresAt) <= Date.now()) redirect("/student");

  return (
    <main className="student-main">
      <Link className="student-back-link" href="/student" prefetch={false}>← Minha candidatura</Link>
      <h1>Corrigir meus dados</h1>
      <p className="intro">Revise os dados solicitados pela coordenação e envie para uma nova análise.</p>
      {correction ? (
        <>
          <section className="panel student-panel correction-details">
            <h2>Motivo da solicitação</h2>
            <p>{correction.reason ?? "Motivo não informado."}</p>
            <p><strong>Prazo:</strong> {dateFormat.format(new Date(correction.expiresAt))}</p>
          </section>
          <CorrectionForm key={correction.correctionRequestId} correction={correction} />
        </>
      ) : (
        <section className="panel student-panel">
          <p className="notice error" role="alert">Não foi possível carregar o formulário de correção. Tente novamente.</p>
          <div className="student-panel-actions"><RefreshStatus /></div>
        </section>
      )}
    </main>
  );
}

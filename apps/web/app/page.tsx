import type { Metadata } from "next";
import { Brand } from "./brand";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Entrar no Trilha" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  // Aceita também os parâmetros dos links de acesso anteriores à padronização.
  const { area } = params;
  const session = params.session ?? params["sessao"];
  const registered = params.registration === "completed" || params["cadastro"] === "concluido";
  const teacher = area === "teacher" || area === "professor";
  const student = area === "student" || area === "aluno";
  const initialRole = teacher ? "TEACHER" : registered || student ? "STUDENT" : "COORDINATOR";
  return (
    <main className="login">
      <section className="cover" aria-label="Pré-vestibular Trilha">
        <Brand />
        <div>
          <p className="cover-title">Seu caminho começa aqui.</p>
          <p>Pré-vestibular Trilha</p>
        </div>
      </section>
      <section className="login-body">
        <p className="overline">Portal de acesso</p>
        <h1>Entrar no Trilha</h1>
        {(session === "expired" || session === "expirada") && (
          <p className="notice" role="status">Sua sessão expirou. Entre novamente.</p>
        )}
        {(session === "invalid" || session === "invalida") && (
          <p className="notice" role="status">Entre com sua conta para acessar a área correspondente.</p>
        )}
        {(session === "disconnected" || session === "desconectada") && (
          <p className="notice" role="alert">
            Você saiu deste navegador. Não foi possível confirmar a revogação na API. A sessão expira em até 15 minutos.
          </p>
        )}
        <LoginForm key={initialRole} initialRole={initialRole} registered={registered} />
      </section>
    </main>
  );
}

import type { Metadata } from "next";
import { Brand } from "./brand";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Entrar no Trilha" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ sessao?: string; cadastro?: string; area?: string }>;
}) {
  const { sessao, cadastro, area } = await searchParams;
  const registered = cadastro === "concluido";
  const initialRole = area === "professor" ? "TEACHER" : registered || area === "aluno" ? "STUDENT" : "COORDINATOR";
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
        {sessao === "expirada" && <p className="notice" role="status">Sua sessão expirou. Entre novamente.</p>}
        {sessao === "invalida" && <p className="notice" role="status">Entre com sua conta para acessar a área correspondente.</p>}
        {sessao === "desconectada" && <p className="notice" role="alert">Você saiu deste navegador. Não foi possível confirmar a revogação na API. A sessão expira em até 15 minutos.</p>}
        <LoginForm key={initialRole} initialRole={initialRole} registered={registered} />
      </section>
    </main>
  );
}

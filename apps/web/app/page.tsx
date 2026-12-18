import { Brand } from "./brand";
import { LoginForm } from "./login-form";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ sessao?: string; cadastro?: string; area?: string }>;
}) {
  const { sessao, cadastro, area } = await searchParams;
  const registered = cadastro === "concluido";
  return (
    <main className="login">
      <section className="cover" aria-label="Pré-vestibular Trilha">
        <Brand />
        <div>
          <p className="cover-title">Seu caminho começa aqui.</p>
          <p>Portal de inscrições do pré-vestibular Trilha.</p>
        </div>
      </section>
      <section className="login-body">
        <p className="overline">Portal de inscrições</p>
        <h1>Entrar no Trilha</h1>
        {sessao === "invalida" && <p className="notice" role="status">Entre com sua conta para acessar a área correspondente.</p>}
        {sessao === "desconectada" && <p className="notice" role="alert">Você saiu deste navegador. Não foi possível confirmar a revogação na API. A sessão expira em até 15 minutos.</p>}
        {registered && <p className="notice" role="status">Conta criada e inscrição enviada! Entre com o e-mail do convite e a senha cadastrada para acompanhar a análise.</p>}
        <LoginForm initialRole={registered || area === "aluno" ? "STUDENT" : "COORDINATOR"} />
      </section>
    </main>
  );
}

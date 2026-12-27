# Trilha

Plataforma web de estudo e acompanhamento para um curso pré-vestibular (ENEM).

- **Alunos** resolvem exercícios de múltipla escolha, acompanham desempenho, faltas e correções de redação.
- **Professores** cadastram exercícios e materiais, fazem chamada e corrigem redações.
- **Coordenação** administra disciplinas, turmas, convites e a aprovação de alunos.

Não existe cadastro público: toda conta nasce de um **convite exclusivo** criado pela coordenação, e o aluno ainda passa por aprovação antes de acessar a plataforma.

> **Status:** em desenvolvimento — Etapa 1 (Fundação: convites, aprovação, login e autorização). O front-end (Next.js) entra depois da API.

## Sumário

- [Stack](#stack)
- [Arquitetura](#arquitetura)
- [Pré-requisitos](#pré-requisitos)
- [Como rodar](#como-rodar)
- [Rotas da API](#rotas-da-api)
- [Comandos](#comandos)
- [Banco de dados (Prisma)](#banco-de-dados-prisma)
- [Testes](#testes)
- [Documentação do projeto](#documentação-do-projeto)
- [Roadmap](#roadmap)

## Rotas da API

Com a API em execução, abra o [Swagger UI](http://localhost:3000/docs) para consultar as rotas e enviar requisições. Em **Authorize**, informe o JWT retornado pelo login (inclusive para consultar e enviar correções como aluno). O Swagger UI adiciona o prefixo `Bearer` ao enviar a requisição.

O contrato HTTP está em [docs/openapi.yaml](docs/openapi.yaml) e é servido pela API em `/openapi.yaml`. O navegador carrega o JavaScript e o CSS do Swagger UI pelo jsDelivr.

## Stack

| Camada | Tecnologia |
|---|---|
| Runtime | Node 26 (`.nvmrc`), TypeScript em modo `strict` |
| HTTP | Express + `routing-controllers` |
| Banco | PostgreSQL 17 (Docker Compose) |
| ORM | Prisma 7 (adapter `pg`), migrations versionadas |
| Injeção de dependência | `typedi` |
| Validação | `class-validator` + `class-transformer` |
| Testes | Jest + `ts-jest` + Axios na integração HTTP |
| Logs | `winston` |
| Front-end (futuro) | Next.js |

## Arquitetura

Monorepo com npm workspaces. Hoje existe só a API (`apps/api`); o front entra em `apps/web`.

A API segue **clean architecture** com separação por camadas e contextos de negócio (DDD):

```
apps/api/
  prisma/
    schema.prisma      # modelo de dados (fonte da verdade do banco)
    migrations/        # versionadas
  src/
    domain/            # entidades, value objects, erros de domínio, interfaces (ports)
    application/       # casos de uso (uma classe, um método execute)
    http/              # controllers, DTOs, middlewares
    infrastructure/    # config, Prisma, logger, adapters (hash, e-mail, storage)
    app.ts             # monta o Express
    index.ts           # ponto de entrada
```

Regras principais:

- A dependência só aponta para dentro: `http` e `infrastructure` → `application` → `domain`.
- O `domain` não importa Express, Prisma nem nenhum framework.
- Repositórios e serviços externos são interfaces no `domain`, implementadas na `infrastructure`.
- Controllers são finos: validam a entrada, chamam um caso de uso e traduzem o resultado.
- A autorização de negócio (quem pode o quê) é conferida dentro do caso de uso.

Contextos de negócio: `identity`, `academic`, `questions`, `attendance`, `essays`, `materials`.

## Pré-requisitos

- [nvm](https://github.com/nvm-sh/nvm) (ou Node na versão do `.nvmrc`)
- Docker e Docker Compose

## Como rodar

```bash
# 1. Node na versão do projeto
nvm use

# 2. Instalar dependências e gerar o client do Prisma
npm ci

# 3. Variáveis de ambiente
# Para uma instalação nova, mantenha ambos os arquivos fora do Git.
umask 077
test -e .env || printf 'POSTGRES_PASSWORD=%s\n' "$(openssl rand -hex 32)" > .env
cp -n apps/api/.env.example apps/api/.env
# Em apps/api/.env, use a senha do .env da raiz em DATABASE_URL:
# postgresql://trilha:SENHA@127.0.0.1:5432/trilha
# Defina JWT_SECRET com outro valor, gerado separadamente com openssl rand -hex 32.
# Configure também INVITATION_TOKEN_KEYS conforme a seção de variáveis abaixo.

# 4. Banco
docker compose up -d db

# 5. Aplicar as migrations (dentro de apps/api)
cd apps/api
npx prisma migrate deploy --config prisma7.config.ts
cd ../..

# 6. Servidor em desenvolvimento
npm run dev:api
```

Para um volume existente, alterar POSTGRES_PASSWORD no Compose não troca a senha do usuário no PostgreSQL. Para substituir uma senha antiga, use o terminal interativo abaixo. Atualize o .env da raiz e a DATABASE_URL da API com a mesma nova senha. Recrie o serviço sem remover o volume e reinicie a API.

~~~bash
docker compose exec db psql -U trilha -d trilha -c '\password trilha'
docker compose up -d --force-recreate db
~~~

Verifique em `GET http://localhost:3000/health`. A resposta esperada é:

```json
{ "status": "ok", "database": "up" }
```

### Variáveis de ambiente

| Variável | Obrigatória | Padrão | Descrição |
|---|---|---|---|
| `DATABASE_URL` | sim | — | URL de conexão do PostgreSQL |
| `PORT` | não | `3000` | Porta da API |
| `JWT_SECRET` | sim | — | Chave de assinatura do JWT com 64 caracteres hexadecimais |
| `INVITATION_TOKEN_KEY_ID` | sim | — | Identificador da chave ativa de cifragem de convites |
| `INVITATION_TOKEN_KEYS` | sim | — | Objeto JSON identificador → chave de 64 caracteres hexadecimais, independente do JWT |

Para configurar a recuperação de convites, gere **outra** chave com `openssl rand -hex 32` e configure em `apps/api/.env`:

```dotenv
INVITATION_TOKEN_KEY_ID=v1
INVITATION_TOKEN_KEYS='{"v1":"SUBSTITUA_PELA_CHAVE_GERADA"}'
```

Não versione as chaves. Mantenha-as em um gerenciador de segredos ou ambiente protegido, com backup seguro. A API exige essa configuração na inicialização. Para rotacionar, acrescente uma nova chave (`v2`) ao JSON e altere o identificador ativo para `v2`; mantenha as chaves anteriores até que os convites correspondentes deixem de estar abertos. A consulta não estende a validade nem recifra o token. Se uma chave anterior tiver sido perdida, o convite aberto correspondente poderá ser reemitido explicitamente.

A migration de convites adiciona uma coluna nullable sem alterar os hashes existentes. Convites antigos permanecem válidos até seu prazo original, mas somente a reemissão explícita gera um novo link.

## Comandos

Executar a partir da raiz do repositório.

| O quê | Comando |
|---|---|
| Instalar dependências | `npm ci` |
| Gerar o client do Prisma | `npm run db:generate -w apps/api` |
| Subir o banco | `docker compose up -d db` |
| Servidor em desenvolvimento | `npm run dev:api` |
| Build | `npm run build -w apps/api` |
| Iniciar o build | `npm run start -w apps/api` |
| Cadastrar um coordenador | `npm run coordinator:create -w apps/api` |
| Lint | `npm run lint` |
| Corrigir lint | `npm run lint:fix -w apps/api` |
| Typecheck | `npm run typecheck` |
| Formatar | `npm run format -w apps/api` |
| Testes sem banco | `npm test -w apps/api` |
| Subir o PostgreSQL de testes e aplicar as migrations | `npm run db:test:prepare -w apps/api` |
| Integração e E2E com banco | `npm run test:integration -w apps/api` |

### Cadastrar um coordenador

Com o PostgreSQL em execução e as migrations aplicadas, rode na raiz do projeto:

```bash
nvm use
npm run coordinator:create -w apps/api
```

O comando usa a `DATABASE_URL` do ambiente ou de `apps/api/.env`. Confira o banco de destino
exibido no terminal antes de confirmar. Informe nome, e-mail, telefone com DDD e senha. A
digitação da senha fica oculta. Após a confirmação, a conta ativa e o perfil de equipe
são criados na mesma transação.

Em produção:

- Execute o comando por um ambiente de administração autorizado, com acesso à rede privada do PostgreSQL.
  Restrinja o acesso à porta do banco à API e aos ambientes de administração autorizados.
- Guarde a `DATABASE_URL` em um gerenciador de segredos e injete-a como variável de ambiente.
  Mantenha a URL completa e as credenciais fora do repositório, da documentação pública e dos logs.
- Use uma conta do PostgreSQL com as permissões necessárias ao cadastro, sem privilégios de superusuário.

## Banco de dados (Prisma)

Rodar dentro de `apps/api`. O arquivo de configuração tem nome diferente do padrão, então é preciso passar `--config`.

| O quê | Comando |
|---|---|
| Criar e aplicar migration (dev) | `npx prisma migrate dev --name <nome> --config prisma7.config.ts` |
| Aplicar migrations existentes | `npx prisma migrate deploy --config prisma7.config.ts` |
| Validar o schema | `npx prisma validate --config prisma7.config.ts` |

Decisões de modelagem que valem destacar:

- `users` guarda só a conta; os dados de cada perfil ficam em `students` e `staff_profiles`.
- Dois estados separados: status da conta (`ACTIVE`, `INACTIVE`) e aprovação do aluno (`PENDING`, `APPROVED`, `REJECTED`).
- O estado do convite (aberto, usado, revogado, expirado) é derivado de datas, não é coluna.
- A dificuldade de um exercício não é armazenada: é uma agregação sobre as primeiras tentativas dos alunos.
- Regras que o Prisma não declara (índices únicos parciais e `CHECK`) entram como SQL manual nas migrations.
- Uma migration já aplicada nunca é editada; mudanças viram migrations novas.

## Testes

Os testes sem banco cobrem o domínio, os serviços de segurança e a camada HTTP.

```bash
npm test -w apps/api
```

Os testes E2E usam Axios para acessar a API por HTTP e Prisma para conferir os dados salvos. O Jest precisa encontrar o banco `trilha_test` preparado. Use essa instância apenas para dados descartáveis.

Na raiz do projeto, suba o serviço e aplique as migrations antes da primeira execução. Repita a preparação quando houver novas migrations ou se o contêiner parar, pois o `db-test` usa `tmpfs`.

```bash
npm run db:test:prepare -w apps/api
```

Com o banco pronto, rode a suíte a partir da raiz.

```bash
npm run test:integration -w apps/api
```

O [setup de integração](apps/api/src/test/setup-sql-tests.cjs) abre um servidor HTTP em uma porta local livre. O Jest seleciona apenas `src/http/controllers/**/*.integration.spec.ts`, executa os arquivos em série e limpa as tabelas da aplicação antes de cada teste. Ao terminar, encerra o servidor, faz a limpeza final e fecha a conexão. O schema e a tabela `_prisma_migrations` são preservados.

## Documentação do projeto

| Arquivo | Conteúdo |
|---|---|
| [`SPEC.md`](SPEC.md) | Requisitos, regras de negócio, modelo de dados e decisões técnicas (fonte da verdade) |
| [`apps/api/prisma/schema.prisma`](apps/api/prisma/schema.prisma) | Modelo de dados |

## Roadmap

1. **Fundação** (em andamento): convites, aprovação de alunos, login e autorização por papel.
2. Estrutura do curso: disciplinas, turmas e matrículas.
3. Exercícios: cadastro, listas, tentativas e correção.
4. Desempenho do aluno e dificuldade calculada.
5. Chamada e faltas.
6. Materiais.
7. Redações com comentários na foto.
8. Painel do professor.
9. Front-end (Next.js) e publicação.

## Segurança e privacidade

- O JWT dura 15 minutos. POST /auth/logout encerra a sessão indicada pelo Bearer. O reinício da API encerra todas as sessões. Gere uma chave própria por ambiente e substitua qualquer chave anteriormente versionada.
- A API mantém sessões e limites em memória em um único processo. Para múltiplas instâncias, use armazenamento compartilhado antes de escalar. Os limites por IP usam o endereço da conexão com a API. As requisições do servidor Next.js compartilham esse endereço.
- Por IP e por minuto, são permitidos 30 logins, 20 aceites, 30 consultas e 20 envios de correção. Listagem e busca compartilham 120 consultas. Após cinco tentativas de login por conta, a espera começa em 30 segundos e dobra até cinco minutos. Sucesso ou fim da janela de 15 minutos zera o contador. Respostas 429 informam Retry-After em segundos.
- O scrypt usa N=16384, r=8 e p=5. O login válido atualiza hashes anteriores com o mesmo N e r e menor p.
- A busca por nome ou e-mail usa POST /student-applications/search com o texto no campo search do JSON. Use GET /student-applications para listar sem pesquisa. Configure proxies e monitoramento para omitir corpos, credenciais, cookies e parâmetros sensíveis dos logs.
- O formulário de correção exige conta ativa e exibe somente os campos solicitados.

Parte dos usuários é menor de idade, então a privacidade é tratada desde o início: senhas com hash forte, tokens de uso único guardados só como hash, logs sem dados pessoais, arquivos privados acessados por URL assinada e temporária. O checklist completo será publicado no fechamento da Etapa 1.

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

## Stack

| Camada | Tecnologia |
|---|---|
| Runtime | Node 26 (`.nvmrc`), TypeScript em modo `strict` |
| HTTP | Express + `routing-controllers` |
| Banco | PostgreSQL 17 (Docker Compose) |
| ORM | Prisma 7 (adapter `pg`), migrations versionadas |
| Injeção de dependência | `typedi` |
| Validação | `class-validator` + `class-transformer` |
| Testes | Jest + `ts-jest` + `supertest` |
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
cp apps/api/.env.example apps/api/.env
# Ajuste DATABASE_URL e gere o valor de JWT_SECRET com openssl rand -hex 32

# 4. Banco
docker compose up -d db

# 5. Aplicar as migrations (dentro de apps/api)
cd apps/api
npx prisma migrate deploy --config prisma7.config.ts
cd ../..

# 6. Servidor em desenvolvimento
npm run dev:api
```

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

## Rotas da API

| Método e rota | Acesso | Resposta de sucesso |
|---|---|---|
| `GET /health` | Público | `200` com o status da API e do banco |
| `POST /auth/login` | Público | `200` com `accessToken` |
| `POST /invitations` | Coordenador ativo com perfil de equipe | `201` com `invitationId`, `token` e `expiresAt` |

### Login

Envie o e-mail e a senha de uma conta ativa. O JWT retornado em `accessToken` expira em 15 minutos e contém o ID do usuário em `sub` e seu papel em `role`.

```bash
curl -X POST http://localhost:3000/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"coordenador@example.com","password":"sua-senha"}'
```

| Status | Motivo |
|---|---|
| `400` | Corpo inválido |
| `401` | Credenciais inválidas ou conta inativa |

### Criar convite para aluno

Use o `accessToken` de um coordenador no cabeçalho `Authorization`. Envie o e-mail e o telefone do aluno. O `token` retornado é o do convite, que expira em sete dias.

```bash
curl -X POST http://localhost:3000/invitations \
  -H 'Content-Type: application/json' \
  -H 'Authorization: Bearer <accessToken>' \
  -d '{"email":"aluno@example.com","phone":"81999999999"}'
```

| Status | Motivo |
|---|---|
| `400` | Dados do convite inválidos |
| `401` | JWT ausente, inválido ou expirado, ou coordenador sem os requisitos de acesso |
| `403` | O papel no JWT não tem permissão para criar convites |
| `409` | O e-mail já está vinculado a uma conta ou a um convite aberto |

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
| Lint | `npm run lint` |
| Corrigir lint | `npm run lint:fix -w apps/api` |
| Typecheck | `npm run typecheck` |
| Formatar | `npm run format -w apps/api` |
| Testes | `npm test -w apps/api` |
| Testes de integração dos repositórios | `npm run test:integration -w apps/api` |

Para rodar os testes de integração, use um banco PostgreSQL separado e defina
`TEST_DATABASE_URL` com a URL dele. Aplique as migrations nesse banco antes da suíte.

```bash
(cd apps/api && DATABASE_URL="${TEST_DATABASE_URL:?Defina a URL do banco de testes}" npx prisma migrate deploy --config prisma7.config.ts) &&
  npm run test:integration -w apps/api
```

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

- **Casos de uso:** testes unitários com repositórios em memória, sem banco.
- **Repositórios:** testes de integração contra PostgreSQL real (Docker), em planejamento (T1.7c).

```bash
npm test -w apps/api
```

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

Parte dos usuários é menor de idade, então a privacidade é tratada desde o início: senhas com hash forte, tokens de uso único guardados só como hash, logs sem dados pessoais, arquivos privados acessados por URL assinada e temporária. O checklist completo será publicado no fechamento da Etapa 1.

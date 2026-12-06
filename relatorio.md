# Relatório de diagnóstico do projeto Trilha

A Etapa 1 tem uma base HTTP funcional e boa parte do domínio de identidade implementado. A única rota registrada por padrão é `GET /health`. Convites, aceite, aprovação de alunos, login e autorização por papel ainda precisam de casos de uso, persistência e endpoints. Exercícios, chamada, materiais, redações e front-end pertencem às etapas seguintes. [SPEC.md](SPEC.md) · [TASKS.md](TASKS.md) · [Configuração da API](apps/api/src/app.ts)

## Pontos positivos

- **Conta e perfil têm responsabilidades distintas.** O modelo separa `User`, `Student` e `StaffProfile`. O status da conta é independente da aprovação do aluno, o que dá suporte ao acesso restrito de alunos pendentes ou rejeitados. [Schema do Prisma](apps/api/prisma/schema.prisma)
- **O domínio concentra regras de negócio.** A criação do aluno exige contato de emergência. A idade é calculada com a data de referência em Recife. As entidades controlam transições de aprovação e os estados do convite. As interfaces de repositório e `UnitOfWork` dão uma base para implementar a persistência. [Aluno](apps/api/src/domain/identity/entities/student.entity.ts) · [Convite](apps/api/src/domain/identity/entities/invitation.entity.ts) · [UnitOfWork](apps/api/src/domain/identity/repositories/unit-of-work.ts)
- **As operações criptográficas previstas já existem.** O serviço usa scrypt com salt aleatório e comparação em tempo constante. Também gera tokens aleatórios e calcula seu hash. As serializações de usuário e convite omitem os respectivos hashes. [Serviço de criptografia](apps/api/src/infrastructure/security/crypto.service.ts) · [Usuário](apps/api/src/domain/identity/entities/user.entity.ts) · [Convite](apps/api/src/domain/identity/entities/invitation.entity.ts)
- **A base HTTP é testável.** O health check recebe o cliente de banco por injeção. Os testes cobrem os retornos `200` e `503` com um substituto do banco. [Testes do health check](apps/api/src/app.spec.ts)

## Falhas e riscos

| Prioridade | Diagnóstico |
| --- | --- |
| Alta | **Faltam quatro restrições SQL previstas no SPEC §7.3.** As migrations ainda não incluem os índices únicos parciais de alternativa correta, primeira tentativa e convite por e-mail, nem o `CHECK` de notas de redação. O índice de alternativas garante no máximo uma correta. A existência de uma alternativa correta também precisa ser exigida no fluxo de cadastro. [SPEC.md](SPEC.md) · [Migrations](apps/api/prisma/migrations) |
| Alta | **A reemissão após expiração precisa ser compatível com o índice de convites.** O predicado descrito no SPEC inclui convites expirados que continuam sem uso e sem revogação. A entidade só permite revogar convites abertos. Com o índice proposto, esse estado pode bloquear um novo convite para o mesmo e-mail. [SPEC.md](SPEC.md) · [Entidade Invitation](apps/api/src/domain/identity/entities/invitation.entity.ts) |
| Média | **`Phone` cumpre parcialmente a T1.5c.** A normalização remove letras junto com a pontuação antes da validação. O código guarda valores com ou sem `55` como representações diferentes do mesmo telefone e não implementa `equals`. [TASKS.md](TASKS.md) · [Phone](apps/api/src/domain/identity/value-objects/phone.vo.ts) |
| Média | **O contrato HTTP de erros está incompleto.** O domínio armazena `statusCode`, falta um fallback 404 em JSON e os erros do `routing-controllers` recebem um código genérico. Em respostas 500, o erro inteiro é enviado ao console, o que exige filtragem antes de tratar dados pessoais e tokens nas rotas de identidade. [CLAUDE.md](CLAUDE.md) · [BaseError](apps/api/src/domain/errors/base.error.ts) · [Middleware de erros](apps/api/src/http/middleware/error-handler.middleware.ts) |
| Média | **A migration de contatos e blocos descarta dados antigos.** Ela remove `guardians`, `question_images` e `questions.statement` sem copiar os dados. O plano pressupõe ausência de dados em produção. Se houver registros em um ambiente anterior, eles serão perdidos ao aplicar essa migration. [Migration de contatos e blocos](apps/api/prisma/migrations/20261128005031_emergency_contact_and_question_blocks/migration.sql) · [TASKS.md](TASKS.md) |

## Divergências entre documentação e código

- **TASKS.md.** A troca de `Guardian` por `EmergencyContact` e a migration de contatos e blocos já existem. `routing-controllers` e `winston` já estão no workspace da API. `InvalidEmailError` e `WeakPasswordError` já usam status 400. A T1.6 segue em preparação, com as interfaces presentes e casos de uso, fakes e integração pendentes. [TASKS.md](TASKS.md) · [Entidades de identidade](apps/api/src/domain/identity/entities) · [Dependências da API](apps/api/package.json) · [Erros de domínio](apps/api/src/domain/errors)
- **CLAUDE.md e README.** Ambos ainda tratam o `.env.example` como pendente, embora esteja versionado. As instruções divergem sobre a necessidade de `--config` no Prisma. O `CLAUDE.md` diz que `any` gera aviso, mas a regra está desativada no ESLint. Os scripts `test` e `build` existem no workspace da API. [CLAUDE.md](CLAUDE.md) · [README](readme.md) · [Exemplo de ambiente](apps/api/.env.example) · [ESLint](apps/api/eslint.config.mjs) · [Scripts da raiz](package.json)
- **SPEC.md.** A RN-06 descreve a tentativa como imutável, enquanto a RN-07 prevê alterar `reset_at` e a RN-18 prevê recalcular `is_correct`. Vale explicitar quais campos podem mudar. No `TASKS.md`, vale explicitar que o DTO rejeita e-mail e telefone enviados no aceite e que o caso de uso obtém os dois valores exclusivamente do convite. [SPEC.md](SPEC.md) · [TASKS.md](TASKS.md)

## Ordem recomendada de melhoria

1. **Fechar as regras de convite e persistência.** Definir validade e reemissão, alinhar o índice SQL com a decisão e implementar o aceite em uma transação. Validar no PostgreSQL que dois aceites simultâneos produzem um único sucesso e que uma falha não deixa conta ou perfil incompleto.
2. **Completar o fluxo da Etapa 1.** Ligar casos de uso, repositórios, seed da coordenação e endpoints. Resolver a estratégia de autenticação D10 antes do login e testar acesso de alunos pendentes, rejeitados e aprovados, além de contas inativas.
3. **Fechar a base HTTP e validar o setup de um clone limpo.** Padronizar 404, 401 e 403, mapear erros de domínio para HTTP na camada de apresentação e filtrar os logs. Conferir os comandos do Prisma e atualizar o README, o plano de tarefas e as instruções do projeto a partir do procedimento validado.

## Verificações e limites

Com Node `26.13.1`, lint e typecheck passaram. O Jest executou **164 testes em 11 suítes**, todos aprovados, e emitiu o aviso `TS151002` sobre `NodeNext` e `isolatedModules`. A revisão usou o checkout existente, com o cliente Prisma já gerado. A instalação em clone limpo e a aplicação das migrations em PostgreSQL real ficaram sem validação.

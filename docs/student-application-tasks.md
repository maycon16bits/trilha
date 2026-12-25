# Trilha — Tarefas pendentes de candidaturas

O link de convite permite criar a conta. Depois do cadastro, o aluno acompanha a candidatura e corrige seus dados pela sessão autenticada.

As rotas novas e os contratos abaixo são propostas de implementação. A numeração segue o planejamento original.

| Tarefa | Área | Depende de |
| --- | --- | --- |
| 3. Consultar a própria candidatura | API | — |
| 4. Corrigir dados com a sessão do aluno | API e banco | 3 |
| 5. Recuperar o link de convite aberto | API e banco | — |
| 6. Atualizar os detalhes do convite | Web, coordenação | 5 |
| 7. Retirar o compartilhamento da correção | Web, coordenação | 4 e 8 |
| 8. Acompanhar e corrigir a candidatura | Web, aluno | 3 e 4 |

**Ordem de entrega.** Desenvolver 3, 4, 8 e 7 nessa sequência. Publicar a mudança de autenticação da correção junto com as duas interfaces para que o aluno sempre tenha um caminho para responder. As tarefas 5 e 6 podem avançar em paralelo.

## 3. Consultar a própria candidatura

**O que fazer**

Permitir que o aluno autenticado consulte sua situação, inclusive quando aguarda análise, precisa corrigir dados ou teve a candidatura rejeitada.

**Como implementar**

- Criar o caso de uso `ViewMyStudentApplicationUseCase` e a rota `GET /student-applications/me`. Registrar e testar a rota estática antes de `/:studentId` para evitar que o roteador interprete `me` como UUID.
- Exigir uma conta ativa com papel `STUDENT`. Obter a identidade da sessão validada pelo middleware. A consulta deve usar exclusivamente esse ID.
- Retornar `approvalStatus`, `rejectionReason` e `correction`. Para uma correção pendente, incluir motivo, campos solicitados, data do pedido e prazo. Retornar `correction: null` quando não houver pedido.
- Reutilizar a regra da listagem para indicar uma correção vencida. Manter `CORRECTION_REQUESTED` como estado persistido e expor `CORRECTION_EXPIRED` como situação de exibição. Uma correção concluída não deve aparecer como pendência.

**Entregável**

- [ ] Endpoint autenticado e documentado no OpenAPI, com exemplos para as cinco situações de exibição.
- [ ] Testes comprovam que cada aluno consulta apenas sua candidatura e cobrem sessão inválida, perfil indevido, conta inativa e candidatura inexistente.

## 4. Substituir o token de correção pela sessão do aluno

**O que fazer**

Permitir que o aluno consulte e responda ao pedido após fazer login. O coordenador deve conseguir registrar a solicitação sem gerar um link.

**Como implementar**

- Adaptar `RequestStudentApplicationCorrectionUseCase` para deixar de gerar o token. Retornar o identificador da solicitação, o aluno, o status e o prazo. Preservar os campos e o motivo registrados.
- Adaptar `GET /student-applications/correction/form` e `POST /student-applications/correction/submit` para usar o JWT de um aluno ativo. Atualizar os casos de uso de consulta e envio, o middleware, a injeção de dependências e os repositórios.
- Buscar o pedido mais recente pelo aluno autenticado. Validar titularidade, status, prazo e conclusão. Incluir o identificador do pedido no formulário e conferir esse identificador no envio para impedir que uma aba antiga responda a um pedido novo.
- Devolver os valores atuais dos campos liberados. Exigir todos os campos solicitados, permitir a confirmação dos valores atuais e recusar campos extras. Uma falha de validação deve manter o pedido aberto.
- Na mesma transação, gravar as alterações, preencher `completedAt` e devolver a candidatura a `PENDING`. Garantir que apenas um envio concorrente seja aceito.
- Preparar a migração de `StudentApplicationCorrection.tokenHash`. Preservar os pedidos existentes e permitir que pedidos ainda válidos sejam respondidos pela conta. Remover a coluna e a consulta por hash após a transição dos clientes. Manter os tokens de convite e recuperação de senha.

**Entregável**

- [ ] Fluxo completo de consulta e reenvio autenticado, com migration e OpenAPI atualizados.
- [ ] Testes cobrem pedido anterior à migração, campos ausentes ou indevidos, aluno diferente, pedido vencido, envio duplicado, formulário desatualizado e retorno à análise.

## 5. Recuperar o mesmo link de um convite aberto

**O que fazer**

Permitir que a coordenação recupere o link original de um convite com status `AWAITING_SUBMISSION`, inclusive após encerrar a sessão ou trocar de dispositivo.

**Como implementar**

- Revisar a RN-20 em `SPEC.md` para documentar a exceção dos convites. O banco hoje guarda apenas o hash, que permite validar o token, mas não recuperar o valor original.
- Para novos convites, manter o hash de validação e persistir também o token cifrado com criptografia autenticada. Guardar a chave fora do banco e do repositório. Prever identificação da chave e rotação.
- Criar `GET /invitations/:invitationId` para coordenadores ativos. Retornar e-mail, telefone, status, criação e validade. Liberar o token apenas quando o convite estiver aberto e puder ser recuperado. Usar `Cache-Control: no-store` e evitar tokens na listagem e nos logs.
- Invalidar o acesso ao segredo após uso, revogação ou vencimento. Consultar o convite deve preservar o link e o prazo originais.
- Para convites antigos com apenas o hash, sinalizar que o link é irrecuperável. Disponibilizar reemissão explícita que revogue o anterior e crie outro na mesma transação. A consulta nunca deve disparar uma reemissão.

**Entregável**

- [ ] Migration, regra de negócio revisada, consulta e reemissão documentadas e testadas.
- [ ] Duas consultas autorizadas ao mesmo convite aberto recuperam o mesmo token. Convites encerrados e usuários sem permissão não recebem o segredo.
- [ ] Testes comprovam que a reemissão de um convite antigo invalida o link anterior e mantém apenas um convite aberto por e-mail.

## 6. Atualizar a barra lateral de detalhes do convite

**O que fazer**

Em **Candidaturas → Convite enviado → Ver detalhes**, permitir consultar os contatos do aluno e copiar novamente o link.

**Como implementar**

- Usar `invitationId` para consultar os detalhes no servidor do Next.js ao abrir a barra lateral. Manter os filtros, a paginação e a posição da lista.
- Exibir e-mail, telefone, status, data de criação e prazo. Reutilizar o formato `/invitation#token=...` e a ação **Copiar link** da criação. Atualizar o aviso atual de exibição única.
- Tratar carregamento, falha de consulta e falha da área de transferência. Se o convite tiver sido usado, revogado ou expirado desde a listagem, atualizar o estado exibido e ocultar a cópia.
- Para convites antigos irrecuperáveis, exibir **Reemitir convite** com confirmação de que o link anterior perderá a validade.

**Entregável**

- [ ] A coordenação consegue fechar o painel, recarregar a página, reabrir o convite e copiar o mesmo link.
- [ ] A seta, o clique externo e a tecla Esc fecham a barra lateral. A lista mantém o contexto da consulta.
- [ ] O painel diferencia convite disponível, convite legado e convite encerrado.

## 7. Retirar o compartilhamento do link de correção

**O que fazer**

Concluir a solicitação dentro do painel da coordenação. O aluno verá a pendência quando acessar a conta.

**Como implementar**

- Adaptar a ação do servidor em `apps/web/app/student-applications/actions.ts` e o tipo `DecisionResult` para aceitar a resposta da tarefa 4 sem exigir token.
- Remover de `decision-drawer.tsx` a montagem da mensagem, o endereço de correção e os botões de cópia. Manter a seleção dos campos e o motivo obrigatório.
- Exibir a confirmação do registro e o prazo. Ao fechar, atualizar a listagem mantendo a busca, o filtro e a página quando ainda existir.
- Preservar os dados preenchidos em caso de erro de validação. Se outro coordenador já tiver avaliado a candidatura, informar o conflito e atualizar o painel.

**Entregável**

- [ ] A coordenação solicita a correção, recebe a confirmação e consulta a pendência em **Ver detalhes**.
- [ ] O compartilhamento de links fica restrito aos convites. Validar o fluxo junto com a tarefa 8.

## 8. Implementar a área de acompanhamento do aluno

**O que fazer**

Direcionar o aluno autenticado à tela adequada à situação da candidatura e permitir que responda às correções dentro da plataforma.

**Como implementar**

- Ajustar o login em `apps/web/app/actions.ts`, que hoje revoga o JWT do aluno logo após a autenticação. Manter a sessão em cookie HTTP-only, encaminhar o aluno à sua área e consultar a rota da tarefa 3.
- Consultar o estado atualizado ao entrar na área, recarregar a página e concluir um reenvio. Tratar sessão vencida, falha de conexão e saída da conta.
- Separar a permissão para acompanhar a candidatura da permissão para utilizar os recursos educacionais. Exigir aprovação para o acesso a esses recursos.
- Usar os endpoints da tarefa 4 para preencher e enviar o formulário. Mostrar o motivo e permitir edição somente dos campos liberados. Preservar os valores digitados quando houver erro de validação.

| Situação | Tela ou ação esperada |
| --- | --- |
| `PENDING` | Informar que a inscrição está em análise. |
| `CORRECTION_REQUESTED` | Mostrar motivo, campos, prazo e ação **Corrigir meus dados**. |
| `CORRECTION_EXPIRED` | Informar que o prazo terminou e orientar o aluno a procurar a coordenação. Bloquear o envio. |
| `REJECTED` | Mostrar a decisão e o motivo da rejeição. |
| `APPROVED` | Abrir a página inicial genérica do aluno. |

**Entregável**

- [ ] As cinco situações estão acessíveis pelo login e continuam corretas após recarregar a página.
- [ ] Em um teste de ponta a ponta, o coordenador solicita dois campos, o aluno entra, lê o motivo, corrige os dados e reenvia. A candidatura volta para análise e o coordenador vê os dados atualizados.
- [ ] A conta do aluno mantém acesso apenas às telas autorizadas para seu perfil e status.

## Critérios de conclusão das tarefas de API

- [ ] Cada caso de uso alterado ou criado tem testes unitários em arquivo próprio com repositórios em memória.
- [ ] Cada método novo de repositório tem cobertura nas implementações InMemory e Prisma.
- [ ] Cada endpoint alterado ou criado tem testes E2E com repositórios Prisma, usando o banco isolado de testes e limpeza antes e depois.
- [ ] O contrato em `docs/openapi.yaml` inclui autenticação, exemplos de requisição, respostas e erros. As migrations preservam os registros existentes.

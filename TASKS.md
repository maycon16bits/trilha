# Trilha — Guia de tarefas do MVP

**E1 e E2 concluídas. Em andamento — [E3 · Organização acadêmica](#e3).** As tarefas **07B**, **08B** e **09B** aguardam validação.

Este guia acompanha as tarefas do projeto. As regras de negócio ficam em [SPEC.md](./SPEC.md), as convenções em [AGENTS.md](./AGENTS.md) e os contratos da API em [OpenAPI](./docs/openapi.yaml).

## Mapa de entregas

| Entrega | Pares | Dependências | Situação |
| --- | --- | --- | --- |
| [E1 · Candidaturas e convites](#e1) | 01–03 | Base existente | Concluída |
| [E2 · Entrada do professor](#e2) | 04–06 | Login e convites existentes | Concluída |
| [E3 · Organização acadêmica](#e3) | 07–12 | E1, E2 | Em andamento |
| [E4 · Criação e publicação de exercícios](#e4) | 13–17 | E3 | Pendente |
| [E5 · Resolução de listas](#e5) | 18–21 | E4 | Pendente |
| [E6 · Estudo livre e manutenção do banco](#e6) | 22–26 | E5 | Pendente |
| [E7 · Frequência](#e7) | 27–30 | E3 | Pendente |
| [E8 · Materiais](#e8) | 31–32 | E3 | Pendente |
| [E9 · Redações](#e9) | 33–36 | E3 e armazenamento privado | Pendente |
| [E10 · Desempenho](#e10) | 37–38 | E5 para métricas, E7 e E9 para resumos | Pendente |
| [E11 · Encerramento do ano](#e11) | 39 | E3 e módulos em uso | Pendente |
| [E12 · Administração de contas](#e12) | 40–41 | Identidade existente | Pendente |

**Primeiro marco pedagógico.** Após E2, seguir por E3, E4 e E5 até demonstrar uma aula completa. A coordenação matricula o aluno, o professor publica a lista e o aluno responde e recebe a correção. E7 e E8 podem começar assim que E3 estiver pronta. E12 pode avançar em paralelo e deve ser revisada antes do piloto.

## Como usar o guia

- Cada número identifica uma funcionalidade. A letra B indica backend e F indica frontend. Mantenha os IDs ao atualizar o arquivo.
- Marque a tarefa com `[x]` quando o entregável estiver validado. Deixe `[ ]` para o trabalho pendente. Mantenha visíveis os bloqueios ou decisões junto ao par afetado.
- Ao concluir uma entrega, demonstre o fluxo entre os perfis. Atualize a situação no mapa e indique a próxima tarefa no início do arquivo.
- A dificuldade estima o esforço relativo. Fácil vale 1 ponto, média vale 3 e difícil vale 5.

### Critérios de conclusão

- **Backend** — conferir as permissões no caso de uso. Testar as regras de domínio com testes unitários. Verificar os fluxos e a persistência com testes de integração dos casos de uso ou E2E, usando Prisma e PostgreSQL isolado. Cobrir os endpoints alterados com E2E e atualizar o OpenAPI.
- **Frontend** — integrar a interface à API e verificar carregamento, erros, estado vazio, sessão expirada e uso em celular e desktop, conforme o fluxo.
- **Integração** — conferir o cenário esperado e a recusa de acesso por perfil indevido. Executar lint, verificação de tipos e testes aplicáveis. Registrar impedimentos antes de encerrar a tarefa.

<a id="e1"></a>

## E1 · Candidaturas e convites

**Demonstração** — Coordenação convida, aluno se cadastra, corrige e volta à fila para decisão.

**Referências** — RF-01 a 03, RN-01.

Os três pares desta entrega estão concluídos. A correção usa a sessão do aluno. O cancelamento invalida o convite e a consulta de contatos preserva o link para o cadastro.

### 01 · Correção da candidatura

- [x] **[BE] Finalizar o envio da correção** · `01B` · Média
  - **O que fazer** — Conferir na sessão do aluno o pedido atual, o prazo e os campos enviados.
  - **Por quê** — Impedir que uma solicitação antiga altere a candidatura.
  - **Entregável** — O reenvio válido volta a `PENDING`. Pedidos vencidos e dados incompletos são recusados sem consumir a solicitação.

- [x] **[FE] Concluir a tela de correção** · `01F` · Média
  - **O que fazer** — Mostrar o motivo, o prazo e apenas os campos solicitados. Permitir confirmar valores ou alterá-los.
  - **Por quê** — Permitir que o aluno resolva a pendência na própria conta.
  - **Entregável** — O aluno envia os dados e a coordenação vê a candidatura novamente na fila de análise.

### 02 · Cancelamento de convite

- [x] **[BE] Revogar convite aberto** · `02B` · Média
  - **O que fazer** — Permitir à coordenação cancelar o link sem gerar outro e apagar a cópia cifrada.
  - **Por quê** — Interromper um convite enviado ao contato errado.
  - **Entregável** — Link antigo recusado e novo convite permitido para o contato corrigido.

- [x] **[FE] Cancelar convite nos detalhes** · `02F` · Fácil
  - **O que fazer** — Exibir confirmação e atualizar o estado do convite.
  - **Por quê** — Evitar o compartilhamento após cancelamento.
  - **Entregável** — O link desaparece e o coordenador pode iniciar novo convite.

### 03 · Conferência de contatos

- [x] **[BE] Consultar contatos do convite válido** · `03B` · Média
  - **O que fazer** — Validar o convite pelo token sem consumi-lo em `POST /invitations/contacts` e devolver apenas e-mail e telefone.
  - **Por quê** — Permitir a conferência dos contatos antes da criação da conta.
  - **Entregável** — Convite inválido não revela dados e o válido continua disponível para o aceite.

- [x] **[FE] Conferir contatos no cadastro** · `03F` · Fácil
  - **O que fazer** — Mostrar os contatos bloqueados e orientar divergências.
  - **Por quê** — Evitar cadastro com dados incorretos.
  - **Entregável** — Aluno confere os dados sem poder substituí-los no envio.

<a id="e2"></a>

## E2 · Entrada do professor

**Demonstração** — Professor aceita o convite e entra na própria área.

**Referências** — RF-02, 04 e 05.

Os três pares desta entrega estão concluídos. No aceite docente, o professor informa nome e senha. A API obtém os contatos do convite e ativa a conta sem aprovação (D18 e D22).

### 04 · Convites para professores

- [x] **[BE] Emitir convites docentes** · `04B` · Média
  - **O que fazer** — Permitir que a coordenação crie, liste, consulte, revogue e reemita convites `TEACHER`. Preservar o fluxo `STUDENT` e oferecer a consulta dos contatos do convite docente válido.
  - **Por quê** — Separar a entrada de professores da aprovação de alunos e impedir a escolha indevida de perfil.
  - **Entregável** — A coordenação emite um convite docente e recupera seu link. A API rejeita e-mail já cadastrado, convite aberto duplicado e criação por outro perfil. Convites docentes ficam fora das candidaturas de alunos.
  - **Situação** — Rotas em `/teacher-invitations` implementadas e documentadas.

- [x] **[FE] Convidar professores** · `04F` · Média
  - **O que fazer** — Adicionar à área da coordenação uma lista de convites docentes e um formulário com e-mail e telefone. Exibir situação e ações disponíveis nos detalhes.
  - **Por quê** — Permitir que a coordenação acompanhe a entrada da equipe sem misturá-la à fila de alunos.
  - **Entregável** — A coordenação cria, copia e cancela um convite. O painel reflete a mudança e oferece reemissão quando permitida pela API.
  - **Situação** — Painel implementado em `/teacher-invitations`. O link abre o cadastro da 05F.

### 05 · Cadastro do professor

- [x] **[BE] Aceitar convite docente** · `05B` · Difícil
  - **O que fazer** — Validar o convite `TEACHER`, obter os contatos dele e criar `User` e `StaffProfile` na mesma transação que consome o convite.
  - **Por quê** — Evitar contas sem perfil, duplicidade no aceite e criação indevida de cadastro estudantil.
  - **Entregável** — O aceite gera uma conta docente ativa conforme D22. Reutilização e convite de outro perfil são recusados. Falhas de gravação preservam o convite e não deixam conta parcial.
  - **Situação** — `POST /teacher-invitations/accept` implementado e documentado.

- [x] **[FE] Cadastrar professor por convite** · `05F` · Média
  - **O que fazer** — Exibir e-mail e telefone bloqueados, solicitar nome e senha, enviar apenas `token`, `name` e `password` e tratar convites indisponíveis.
  - **Por quê** — Permitir que o professor crie a conta com os contatos previamente cadastrados.
  - **Entregável** — O professor conclui o cadastro e chega ao login docente. Um convite expirado, revogado ou usado apresenta orientação para o próximo passo.
  - **Situação** — Cadastro implementado em `/invitation/teacher` com consulta dos contatos e redirecionamento para `/?area=teacher`.

### 06 · Acesso do professor

- [x] **[BE] Consultar o perfil docente** · `06B` · Fácil
  - **O que fazer** — Reutilizar a autenticação existente e consultar o próprio perfil docente pelo usuário da sessão. Conferir papel e conta ativa no banco.
  - **Por quê** — Permitir que a área docente identifique o professor com segurança.
  - **Entregável** — O professor recebe apenas seu perfil. A consulta recusa sessão inválida, conta inativa e outros papéis.
  - **Situação** — `GET /teachers/me` implementado e documentado.

- [x] **[FE] Entrar na área do professor** · `06F` · Fácil
  - **O que fazer** — Incluir a opção Professor no login, tratar a sessão `TEACHER` e direcionar à página inicial docente.
  - **Por quê** — Dar ao professor um caminho de entrada independente da candidatura de aluno.
  - **Entregável** — O professor entra, vê sua identificação e sai. A sessão expirada volta ao login e os outros perfis mantêm seus destinos.
  - **Situação** — Login, página `/teacher`, consulta de `GET /teachers/me` e saída implementados. A listagem de turmas depende das tarefas 11B e 11F.

<a id="e3"></a>

## E3 · Organização acadêmica

**Demonstração** — Coordenação monta uma turma e professor e aluno enxergam seus vínculos.

**Referências** — RF-07 a 09 e 11.

O plano separa aprovação e matrícula. Confirmar D13 antes do par 10.

### 07 · Catálogo de disciplinas

- [ ] **[BE] Manter catálogo de disciplinas** · `07B` · Média
  - **O que fazer** — Criar, listar, editar e restringir remoção de disciplina vinculada, incluindo permissão de redação.
  - **Por quê** — Reutilizar disciplinas entre anos.
  - **Entregável** — Alterar nome preserva vínculos e disciplina em uso não é excluída.
  - **Validação pendente** — API, testes e OpenAPI implementados. Aplicar a migration `20261225220000_unique_normalized_subject_name` e validar lint, tipos, testes de domínio e E2E. Conferir unicidade sem acentos ou distinção de caixa e bloqueio por turma encerrada, assunto ou exercício (RN-28).

- [ ] **[FE] Gerir disciplinas** · `07F` · Média
  - **O que fazer** — Criar listagem e formulário com opção de redação.
  - **Por quê** — Dar autonomia à coordenação.
  - **Entregável** — Coordenação mantém o catálogo e entende impedimentos de remoção.

### 08 · Criação de turmas

- [ ] **[BE] Criar e consultar turmas** · `08B` · Média
  - **O que fazer** — Criar a turma informando somente o ano letivo. Gerar o nome `Pré Universitário - Turma de {ano letivo}`, listar a turma atual e o histórico e consultar os detalhes (RN-27).
  - **Por quê** — Manter uma única grade por ano letivo.
  - **Entregável** — A turma nasce ativa. A API recusa outra turma para o mesmo ano, inclusive se a anterior estiver encerrada.
  - **Validação pendente** — API, OpenAPI e testes escritos. Verificar anos duplicados antes de aplicar a migration `20261225230000_unique_class_group_school_year`. Validar lint, tipos, testes de domínio, integração e E2E, incluindo concorrência, contagens e a virada de ano em Recife.

- [ ] **[FE] Organizar turmas por ano** · `08F` · Fácil
  - **O que fazer** — Exibir uma turma noturna por ano, com busca por ano ou disciplina e sem filtros adicionais. Solicitar apenas o ano no cadastro.
  - **Por quê** — Localizar a turma antes de configurar vínculos.
  - **Entregável** — Turma criada abre sua página de detalhes.

### 09 · Grade e docentes

- [ ] **[BE] Atribuir disciplina e professor** · `09B` · Média
  - **O que fazer** — Listar docentes ativos, consultar a grade, atribuir uma disciplina à turma e trocar o professor responsável preservando o vínculo (RN-29).
  - **Por quê** — Definir o alcance das permissões docentes.
  - **Entregável** — Um professor pode lecionar várias disciplinas. A mesma disciplina não se repete na grade anual.
  - **Validação pendente** — API, OpenAPI e testes escritos. Validar lint, tipos, testes de domínio, integração e E2E, incluindo concorrência, permissões, consulta de turmas encerradas e preservação de listas e materiais ao trocar professor.

- [ ] **[FE] Montar grade da turma** · `09F` · Média
  - **O que fazer** — Selecionar disciplina e professor por vínculo.
  - **Por quê** — Permitir conferir quem leciona cada matéria.
  - **Entregável** — Grade salva reaparece com os responsáveis corretos.

### 10 · Matrículas

- [ ] **[BE] Matricular e desmatricular** · `10B` · Difícil
  - **O que fazer** — Buscar aprovados, criar matrícula ativa e encerrar vínculo sem apagar histórico.
  - **Por quê** — Separar aprovação e acesso às aulas.
  - **Entregável** — Pendente e matrícula duplicada são recusados, desmatrícula preserva registros.

- [ ] **[FE] Gerenciar alunos da turma** · `10F` · Média
  - **O que fazer** — Buscar aprovados, confirmar entrada e saída e atualizar a relação de matriculados.
  - **Por quê** — Dar controle da composição da turma.
  - **Entregável** — Lista reflete a matrícula e a saída após recarregar.

### 11 · Turmas do professor

- [ ] **[BE] Listar turmas do professor** · `11B` · Média
  - **O que fazer** — Filtrar turmas e disciplinas pelos vínculos da sessão.
  - **Por quê** — Restringir ações docentes às turmas atribuídas.
  - **Entregável** — Professor sem vínculo recebe lista vazia e não abre turma alheia.

- [ ] **[FE] Exibir minhas turmas** · `11F` · Fácil
  - **O que fazer** — Mostrar turmas por ano e disciplina na página docente.
  - **Por quê** — Dar contexto às ações de aula.
  - **Entregável** — Professor seleciona uma disciplina ou vê orientação sem vínculos.

### 12 · Turmas do aluno

- [ ] **[BE] Consultar matrículas do aluno** · `12B` · Média
  - **O que fazer** — Revalidar conta e aprovação no banco e consultar vínculos próprios.
  - **Por quê** — Limitar o conteúdo a alunos autorizados.
  - **Entregável** — Aprovado sem matrícula recebe lista vazia e pendente só acessa candidatura e correções permitidas.

- [ ] **[FE] Abrir o início acadêmico** · `12F` · Média
  - **O que fazer** — Trocar o aviso de aprovado por turmas e disciplinas quando houver matrícula.
  - **Por quê** — Oferecer um próximo passo após a aprovação.
  - **Entregável** — Aprovado sem turma vê orientação e matriculado abre sua turma.

<a id="e4"></a>

## E4 · Criação e publicação de exercícios

**Demonstração** — Professor cadastra questões e publica uma lista para a turma.

**Referências** — RF-12 a 15.

Definir os blocos aceitos e o suporte a fórmulas em D6 e D25 antes do editor. O enunciado deve ser o último bloco.

### 13 · Assuntos

- [ ] **[BE] Cadastrar assuntos** · `13B` · Média
  - **O que fazer** — Permitir criar e consultar assuntos de disciplinas lecionadas em turmas ativas.
  - **Por quê** — Organizar questões e filtros.
  - **Entregável** — Assunto de outra disciplina é recusado no vínculo.

- [ ] **[FE] Selecionar assunto** · `13F` · Fácil
  - **O que fazer** — Oferecer busca e criação no editor de questões.
  - **Por quê** — Evitar interromper o cadastro.
  - **Entregável** — Assunto criado fica selecionado na disciplina certa.

### 14 · Cadastro de questões

- [ ] **[BE] Cadastrar questão com alternativas** · `14B` · Difícil
  - **O que fazer** — Gravar disciplina, assunto, origem, ano, fonte, blocos ordenados e uma única resposta correta.
  - **Por quê** — Formar banco reutilizável entre turmas.
  - **Entregável** — Recusa menos de três blocos, enunciado fora do fim e gabarito ambíguo.

- [ ] **[FE] Montar questão em blocos** · `14F` · Difícil
  - **O que fazer** — Criar editor com ordenação, alternativas, gabarito e prévia.
  - **Por quê** — Permitir revisar a questão antes de salvar.
  - **Entregável** — Ordem e alternativas persistem e erros identificam o campo.

### 15 · Imagens nas questões

- [ ] **[BE] Vincular imagens ao enunciado** · `15B` · Difícil
  - **O que fazer** — Validar arquivo e autorizar gravação e leitura da imagem pela questão.
  - **Por quê** — Suportar gráficos e figuras nas provas.
  - **Entregável** — Imagem válida reaparece na posição salva e arquivo inválido é recusado.

- [ ] **[FE] Inserir imagem no editor** · `15F` · Média
  - **O que fazer** — Adicionar envio, prévia, texto alternativo e substituição.
  - **Por quê** — Permitir revisar a figura no contexto.
  - **Entregável** — Professor posiciona a imagem e pode repetir envio que falhou.

### 16 · Rascunho da lista

- [ ] **[BE] Salvar lista em rascunho** · `16B` · Média
  - **O que fazer** — Consultar banco docente e salvar título, aula, turma e questões ordenadas da mesma disciplina.
  - **Por quê** — Preparar atividades antes de liberá-las.
  - **Entregável** — Rascunho recuperável sem visibilidade para aluno.

- [ ] **[FE] Montar lista de exercícios** · `16F` · Média
  - **O que fazer** — Filtrar questões, adicionar, remover, ordenar e salvar.
  - **Por quê** — Permitir planejar a aula em etapas.
  - **Entregável** — Professor reabre a lista com os itens na ordem definida.

### 17 · Publicação da lista

- [ ] **[BE] Publicar lista** · `17B` · Média
  - **O que fazer** — Verificar vínculo docente, turma ativa e itens válidos antes de publicar.
  - **Por quê** — Liberar apenas atividades prontas.
  - **Entregável** — Lista vazia ou de turma alheia não é publicada.

- [ ] **[FE] Confirmar publicação** · `17F` · Fácil
  - **O que fazer** — Exibir turma, disciplina e quantidade antes de publicar.
  - **Por quê** — Reduzir publicação na turma errada.
  - **Entregável** — Professor vê estado publicado após confirmação.

<a id="e5"></a>

## E5 · Resolução de listas

**Demonstração** — Aluno abre a lista, responde e recebe correção imediata.

**Referências** — RF-16 e 18.

Antes do par 21, definir se uma resposta dada em outra lista conta para o progresso da lista atual. A primeira tentativa continua única por aluno e questão.

### 18 · Listas disponíveis

- [ ] **[BE] Listar atividades publicadas** · `18B` · Média
  - **O que fazer** — Buscar listas por matrícula ativa e disciplina sem incluir respostas.
  - **Por quê** — Mostrar ao aluno o que pode resolver.
  - **Entregável** — Rascunhos e listas de outras turmas ficam ausentes.

- [ ] **[FE] Exibir listas da turma** · `18F` · Fácil
  - **O que fazer** — Organizar atividades por disciplina e data de aula.
  - **Por quê** — Facilitar a escolha da atividade.
  - **Entregável** — Aluno abre uma lista publicada ou vê que ainda não há listas.

### 19 · Leitura das questões

- [ ] **[BE] Servir questões da lista** · `19B` · Média
  - **O que fazer** — Entregar os blocos e as alternativas na ordem da lista sem revelar o gabarito antes da resposta.
  - **Por quê** — Preservar a validade da primeira tentativa.
  - **Entregável** — A API recusa a consulta de questão fora da lista e não indica a alternativa correta antes da resposta.

- [ ] **[FE] Exibir questão ao aluno** · `19F` · Média
  - **O que fazer** — Renderizar texto, imagens, alternativas e navegação.
  - **Por quê** — Oferecer leitura adequada no celular.
  - **Entregável** — Aluno navega na ordem publicada e seleciona uma alternativa.

### 20 · Resposta e correção

- [ ] **[BE] Registrar tentativa e corrigir** · `20B` · Difícil
  - **O que fazer** — Validar alternativa e questão, vincular lista e preservar uma única primeira tentativa por aluno e questão.
  - **Por quê** — Garantir correção imediata e métricas confiáveis.
  - **Entregável** — Resposta devolve resultado e alternativa correta, inclusive com proteção contra envio duplicado.

- [ ] **[FE] Responder e conferir resultado** · `20F` · Média
  - **O que fazer** — Enviar escolha, bloquear duplo clique e mostrar retorno da API.
  - **Por quê** — Dar feedback imediato.
  - **Entregável** — Aluno identifica acerto ou erro, vê a correta e avança.

### 21 · Progresso da lista

- [ ] **[BE] Consultar progresso na lista** · `21B` · Média
  - **O que fazer** — Associar itens às tentativas válidas e distinguir pendências.
  - **Por quê** — Permitir retomar uma atividade interrompida.
  - **Entregável** — Ao reabrir, itens respondidos e pendentes são identificados sem revelar respostas futuras.

- [ ] **[FE] Retomar lista** · `21F` · Média
  - **O que fazer** — Mostrar progresso, próxima pendência e resumo ao concluir.
  - **Por quê** — Evitar perder a posição ao sair.
  - **Entregável** — Aluno fecha a tela, retorna e continua da questão pendente.

<a id="e6"></a>

## E6 · Estudo livre e manutenção do banco

**Demonstração** — Aluno estuda pelo banco, refaz e reseta respostas. Professor mantém o banco.

**Referências** — RF-14, 17, 19 e 22.

Confirmar a amostra mínima e os limites da classificação em D1 e D2. O par 26 depende da decisão sobre correção de gabarito após tentativas em D7.

### 22 · Dificuldade calculada

- [ ] **[BE] Calcular dificuldade** · `22B` · Difícil
  - **O que fazer** — Calcular o percentual de acerto das primeiras tentativas de todos os anos conforme RN-08.
  - **Por quê** — Classificar questões sem distorção por repetição.
  - **Entregável** — Testes cobrem a amostra mínima configurável, os limites de 40% e 80% e a classificação `UNRATED`.

- [ ] **[FE] Identificar dificuldade** · `22F` · Fácil
  - **O que fazer** — Exibir classificação nas consultas de questões.
  - **Por quê** — Orientar a escolha do nível.
  - **Entregável** — Amostra insuficiente aparece como sem classificação.

### 23 · Banco de questões

- [ ] **[BE] Pesquisar questões para estudo** · `23B` · Média
  - **O que fazer** — Filtrar disciplina, assunto, origem, dificuldade e não respondidas e aceitar tentativa sem lista.
  - **Por quê** — Permitir estudo independente.
  - **Entregável** — Filtros combinados respeitam resets e ocultam gabaritos e arquivadas.

- [ ] **[FE] Estudar pelo banco** · `23F` · Média
  - **O que fazer** — Oferecer filtros e reutilizar a tela de resolução.
  - **Por quê** — Praticar fora da lista da aula.
  - **Entregável** — Aluno responde e volta aos resultados mantendo os filtros.

### 24 · Revisão e reset

- [ ] **[BE] Refazer e resetar respostas** · `24B` · Difícil
  - **O que fazer** — Acrescentar tentativa ao refazer e marcar resetAt no escopo confirmado sem excluir tentativas.
  - **Por quê** — Separar revisão pessoal da estatística original.
  - **Entregável** — Primeira tentativa e dificuldade permanecem, progresso pessoal reflete o reset.

- [ ] **[FE] Refazer ou limpar progresso** · `24F` · Média
  - **O que fazer** — Distinguir nova tentativa de reset e confirmar o alcance do reset.
  - **Por quê** — Evitar perda acidental do progresso visível.
  - **Entregável** — Aluno confere o escopo e consegue responder novamente.

### 25 · Manutenção de questões

- [ ] **[BE] Editar e arquivar questões** · `25B` · Média
  - **O que fazer** — Restringir edição ao docente autorizado e preservar referências com tentativas.
  - **Por quê** — Manter o banco atualizado sem perder histórico.
  - **Entregável** — Arquivada sai de novas seleções e permanece no histórico.

- [ ] **[FE] Manter banco docente** · `25F` · Média
  - **O que fazer** — Abrir questão no editor e confirmar arquivamento.
  - **Por quê** — Reaproveitar conteúdos entre anos.
  - **Entregável** — Alteração aparece na prévia e questão arquivada fica identificada.

### 26 · Retificação de gabarito

- [ ] **[BE] Retificar gabarito** · `26B` · Difícil
  - **O que fazer** — Se confirmada D7, recalcular acertos e registrar a mudança em auditoria.
  - **Por quê** — Corrigir uma chave errada de forma consistente.
  - **Entregável** — Tentativas mantêm as escolhas e as métricas refletem a correção.

- [ ] **[FE] Confirmar retificação** · `26F` · Média
  - **O que fazer** — Mostrar alternativa antiga, nova e impacto antes da mudança.
  - **Por quê** — Distinguir revisão de gabarito de edição textual.
  - **Entregável** — Professor confirma a troca e vê resultado atualizado.

<a id="e7"></a>

## E7 · Frequência

**Demonstração** — Professor faz chamada, coordenação justifica e aluno confere faltas.

**Referências** — RF-23 a 25.

Confirmar se qualquer docente da turma abre a chamada (D5) e como auditar a remoção da justificativa quando uma falta é corrigida para presença (D26).

### 27 · Chamada do dia

- [ ] **[BE] Registrar chamada diária** · `27B` · Difícil
  - **O que fazer** — Carregar matrículas ativas e gravar uma chamada por turma e data de Recife.
  - **Por quê** — Evitar duplicidade entre professores.
  - **Entregável** — Segunda chamada no dia é impedida e aluno sem matrícula ativa fica fora.

- [ ] **[FE] Fazer chamada** · `27F` · Média
  - **O que fazer** — Mostrar data, turma, alunos e marcação de presença ou falta.
  - **Por quê** — Permitir conferência durante a aula.
  - **Entregável** — Professor salva e reabre a chamada com as marcações corretas.

### 28 · Justificativas

- [ ] **[BE] Justificar ausência** · `28B` · Média
  - **O que fazer** — Aceitar motivo da coordenação apenas para faltas e permitir consulta pelo docente vinculado.
  - **Por quê** — Reservar a decisão à coordenação.
  - **Entregável** — Professor consulta o motivo e não consegue alterá-lo.

- [ ] **[FE] Registrar justificativa** · `28F` · Média
  - **O que fazer** — Localizar falta por aluno e data e exigir motivo.
  - **Por quê** — Formalizar o atendimento presencial.
  - **Entregável** — Coordenação salva e professor lê o motivo na chamada.

### 29 · Ajustes da chamada

- [ ] **[BE] Corrigir presença** · `29B` · Difícil
  - **O que fazer** — Permitir ajuste por docente vinculado ou coordenação e aplicar RN-25 conforme D26.
  - **Por quê** — Corrigir lançamentos sem manter justificativa incompatível.
  - **Entregável** — Mudança de falta justificada para presença remove o motivo e gera auditoria.

- [ ] **[FE] Revisar chamada** · `29F` · Fácil
  - **O que fazer** — Permitir troca de marcação com aviso sobre justificativa existente.
  - **Por quê** — Prevenir alterações involuntárias.
  - **Entregável** — Chamada reaberta mostra o ajuste confirmado.

### 30 · Histórico de faltas

- [ ] **[BE] Consultar faltas pessoais** · `30B` · Média
  - **O que fazer** — Separar faltas justificadas e não justificadas por mês e histórico.
  - **Por quê** — Evitar somar justificadas ao indicador principal.
  - **Entregável** — Aluno recebe apenas seus lançamentos com datas e motivos.

- [ ] **[FE] Exibir frequência pessoal** · `30F` · Fácil
  - **O que fazer** — Mostrar mês atual, histórico e motivos.
  - **Por quê** — Permitir conferir a frequência.
  - **Entregável** — Totais e detalhes coincidem ao mudar de mês.

<a id="e8"></a>

## E8 · Materiais

**Demonstração** — Professor publica material e aluno matriculado baixa o arquivo.

**Referências** — RF-26.

Usar armazenamento privado e acesso temporário conforme RN-16. O vínculo do aluno deve ser conferido antes da emissão do link.

### 31 · Publicação de materiais

- [ ] **[BE] Publicar material privado** · `31B` · Difícil
  - **O que fazer** — Autorizar professor da disciplina e armazenar PDF ou apresentação com metadados.
  - **Por quê** — Distribuir arquivos apenas à turma correta.
  - **Entregável** — Arquivo privado aparece na disciplina e envio indevido falha.

- [ ] **[FE] Enviar material** · `31F` · Média
  - **O que fazer** — Selecionar turma, disciplina e arquivo e indicar progresso.
  - **Por quê** — Facilitar distribuição pelo professor.
  - **Entregável** — Arquivo enviado reaparece na lista da disciplina.

### 32 · Acesso a materiais

- [ ] **[BE] Autorizar download** · `32B` · Média
  - **O que fazer** — Listar materiais por matrícula e emitir URL temporária após autorização.
  - **Por quê** — Limitar a circulação dos arquivos.
  - **Entregável** — Outra turma não obtém o link e links expirados deixam de funcionar.

- [ ] **[FE] Baixar materiais** · `32F` · Fácil
  - **O que fazer** — Organizar arquivos por disciplina e solicitar acesso ao clicar.
  - **Por quê** — Evitar links vencidos na página.
  - **Entregável** — Aluno baixa o arquivo e pode solicitar novo acesso em caso de expiração.

<a id="e9"></a>

## E9 · Redações

**Demonstração** — Professor corrige uma redação fotografada e aluno consulta a devolutiva.

**Referências** — RF-27 a 31.

Confirmar o tema livre em D8 e o limite de uma foto por redação em D9. Rascunhos permanecem privados até a finalização.

### 33 · Recebimento da redação

- [ ] **[BE] Criar rascunho de redação** · `33B` · Difícil
  - **O que fazer** — Conferir professor, disciplina habilitada e matrícula e guardar tema e foto privada.
  - **Por quê** — Vincular o papel ao aluno correto.
  - **Entregável** — Aluno não vê rascunho e docente sem permissão não envia.

- [ ] **[FE] Fotografar ou enviar redação** · `33F` · Média
  - **O que fazer** — Selecionar aluno, tema e imagem com prévia.
  - **Por quê** — Conferir legibilidade e autoria.
  - **Entregável** — Professor reabre o rascunho com a imagem salva.

### 34 · Comentários na imagem

- [ ] **[BE] Salvar comentários por trecho** · `34B` · Média
  - **O que fazer** — Persistir região proporcional da imagem, comentário e competência opcional.
  - **Por quê** — Preservar posição em diferentes telas.
  - **Entregável** — Anotações são recuperadas com a região original.

- [ ] **[FE] Anotar a imagem** · `34F` · Difícil
  - **O que fazer** — Marcar regiões, editar comentários e associar competência.
  - **Por quê** — Explicar exatamente qual trecho merece revisão.
  - **Entregável** — Marcas permanecem alinhadas após redimensionar ou reabrir.

### 35 · Avaliação e publicação

- [ ] **[BE] Finalizar e revisar notas** · `35B` · Difícil
  - **O que fazer** — Validar cinco notas de 0 a 200 em passos de 40, somar, publicar avaliação geral e datar edições.
  - **Por quê** — Padronizar a correção e indicar revisões.
  - **Entregável** — Total de 0 a 1000 calculado no servidor e revisão datada.

- [ ] **[FE] Avaliar por competência** · `35F` · Média
  - **O que fazer** — Criar campos de nota e avaliação geral com prévia, finalização e edição.
  - **Por quê** — Permitir revisar antes da divulgação.
  - **Entregável** — Professor vê total, estado e última edição.

### 36 · Histórico de redações

- [ ] **[BE] Consultar redações finalizadas** · `36B` · Média
  - **O que fazer** — Devolver histórico pessoal, foto temporária, avaliações e anotações.
  - **Por quê** — Restringir a devolutiva ao aluno.
  - **Entregável** — Consulta por ID alheio ou de rascunho é recusada.

- [ ] **[FE] Ler devolutivas** · `36F` · Média
  - **O que fazer** — Mostrar histórico, notas, foto ampliável e comentários por trecho.
  - **Por quê** — Permitir revisão dos erros.
  - **Entregável** — Aluno seleciona uma marca e lê o comentário correspondente.

<a id="e10"></a>

## E10 · Desempenho

**Demonstração** — Aluno acompanha evolução e equipe acompanha a turma.

**Referências** — RF-20 e 21.

Confirmar D3. O painel pessoal considera as tentativas sem reset. O painel da turma usa as primeiras tentativas.

### 37 · Desempenho do aluno

- [ ] **[BE] Resumir desempenho individual** · `37B` · Difícil
  - **O que fazer** — Agregar tentativas sem reset por disciplina e assunto, faltas do mês e últimas redações.
  - **Por quê** — Mostrar progresso pessoal atualizado.
  - **Entregável** — Acertos e erros conferem com as tentativas válidas após reset.

- [ ] **[FE] Construir painel do aluno** · `37F` · Média
  - **O que fazer** — Apresentar totais, recortes por assunto e atalhos para faltas e redações.
  - **Por quê** — Ajudar o aluno a escolher o que revisar.
  - **Entregável** — Aluno identifica assuntos com erros e abre os detalhes.

### 38 · Desempenho da turma

- [ ] **[BE] Calcular indicadores da turma** · `38B` · Difícil
  - **O que fazer** — Usar primeiras tentativas por aluno e assunto e reunir frequência conforme permissão.
  - **Por quê** — Comparar desempenho sem inflar resultados por repetição.
  - **Entregável** — Reset pessoal não altera o indicador docente e professor não consulta turma alheia.

- [ ] **[FE] Exibir painel da turma** · `38F` · Média
  - **O que fazer** — Filtrar turma, disciplina, aluno e assunto conforme perfil.
  - **Por quê** — Orientar a revisão de conteúdos pela equipe.
  - **Entregável** — Professor consulta suas turmas e coordenação pode alternar entre todas.

<a id="e11"></a>

## E11 · Encerramento do ano

**Demonstração** — Coordenação encerra o ano e preserva o histórico.

**Referências** — RF-10.

Aplicar a regra de somente leitura da RN-12 a cada módulo que recebe uma turma, inclusive quando o acesso ocorre diretamente pela API.

### 39 · Fechamento da turma

- [ ] **[BE] Encerrar turma** · `39B` · Difícil
  - **O que fazer** — Marcar a turma como `CLOSED`, impedir novas gravações vinculadas à turma e preservar matrículas e consultas.
  - **Por quê** — Manter íntegro o histórico de cada ano.
  - **Entregável** — A API recusa alterações na turma encerrada. O histórico permanece disponível e a nova turma pode reutilizar o banco de questões.

- [ ] **[FE] Encerrar e consultar ano anterior** · `39F` · Média
  - **O que fazer** — Pedir confirmação da coordenação e exibir turmas encerradas em modo de leitura.
  - **Por quê** — Evitar lançamentos no ano errado.
  - **Entregável** — Histórico permanece navegável sem controles de edição.

<a id="e12"></a>

## E12 · Administração de contas

**Demonstração** — Coordenação controla contas e usuários recuperam acesso.

**Referências** — RF-05 e 06.

Antes do par 41, definir o canal de recuperação em D16. O e-mail do convite ainda não é verificado. Priorizar esta entrega antes do piloto.

### 40 · Inativação de conta

- [ ] **[BE] Inativar usuário** · `40B` · Difícil
  - **O que fazer** — Autorizar coordenação, atualizar estado e impedir uso de sessões existentes.
  - **Por quê** — Encerrar acesso sem apagar histórico.
  - **Entregável** — Conta inativa não entra nem continua usando sessão anterior.

- [ ] **[FE] Administrar acessos** · `40F` · Média
  - **O que fazer** — Buscar usuário e confirmar inativação com identificação do perfil.
  - **Por quê** — Reduzir risco de bloquear a conta errada.
  - **Entregável** — Coordenação vê o novo estado após confirmação.

### 41 · Recuperação de senha

- [ ] **[BE] Recuperar senha** · `41B` · Difícil
  - **O que fazer** — Após decisão D16, emitir credencial temporária por canal validado, guardar hash e invalidar sessões antigas na troca.
  - **Por quê** — Restabelecer acesso sem confiar automaticamente no e-mail do convite.
  - **Entregável** — Credencial expirada ou reutilizada falha e a senha anterior perde validade.

- [ ] **[FE] Redefinir senha** · `41F` · Média
  - **O que fazer** — Orientar a solicitação pelo canal escolhido e criar formulário de nova senha.
  - **Por quê** — Permitir recuperar a conta sem novo cadastro.
  - **Entregável** — Usuário conclui a troca e acessa a mesma conta.

## Antes do piloto

Revisar com a coordenação as decisões sobre retenção de dados (D11) e tratamento de dados de menores (D24). Verificar restauração de backup, HTTPS, acesso aos arquivos privados e ausência de dados pessoais e tokens nos logs. O escopo do MVP segue a seção 10 da especificação.

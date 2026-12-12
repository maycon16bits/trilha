# Rotas da API

| Método e rota | Acesso | Resposta de sucesso |
|---|---|---|
| `GET /health` | Público | `200` com o status da API e do banco |
| `POST /auth/login` | Público | `200` com `accessToken` |
| `POST /invitations` | Coordenador ativo com perfil de equipe | `201` com `invitationId`, `token` e `expiresAt` |
| `POST /invitations/accept` | Público com token de convite de aluno | `201` com `userId` e `approvalStatus` |
| `GET /student-applications/:studentId` | Coordenador ativo | `200` com `user` e `student` |
| `POST /student-applications/:studentId/approve` | Coordenador ativo | `200` com `studentId` e `approvalStatus` |
| `POST /student-applications/:studentId/reject` | Coordenador ativo | `200` com `studentId` e `approvalStatus` |
| `POST /student-applications/:studentId/request-correction` | Coordenador ativo | `201` com `correctionRequestId`, `studentId`, `approvalStatus`, `token` e `expiresAt` |
| `GET /student-applications/correction/form` | Token de correção | `200` com `fields`, `expiresAt` e `form` |
| `POST /student-applications/correction/submit` | Token de correção | `200` com `studentId` e `approvalStatus` |

## Verificar a API

```bash
curl http://localhost:3000/health
```

A rota retorna `200` com `{ "status": "ok", "database": "up" }` quando o banco responde, ou `503` com `{ "status": "error", "database": "down" }` quando a consulta falha.

## Login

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

## Criar convite para aluno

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

## Aceitar convite e cadastrar aluno

Envie o token retornado pela criação do convite no corpo da requisição. A rota é pública e usa os dados de e-mail e telefone do convite. O telefone em `emergencyContact` é o do contato de emergência.

```bash
curl -X POST http://localhost:3000/invitations/accept \
  -H 'Content-Type: application/json' \
  -d '{
    "token": "<token-do-convite>",
    "name": "Maria Silva",
    "password": "senha1234",
    "birthDate": "2005-01-01",
    "educationLevel": "HIGH_SCHOOL_3",
    "schoolName": "Escola Estadual",
    "schoolSituation": "STUDYING",
    "schoolType": "PUBLIC",
    "emergencyContact": {
      "name": "Joana Silva",
      "relationship": "mãe",
      "phone": "81988887777",
      "isGuardian": true
    }
  }'
```

Use `YYYY-MM-DD` para a data de nascimento. A senha deve ter de 8 a 72 caracteres, com pelo menos uma letra e um número, sem espaços. Todos os campos do exemplo são obrigatórios, com exceção de `schoolType`, que pode ser omitido ou enviado como `null`.

| Campo | Valores aceitos |
|---|---|
| `educationLevel` | `HIGH_SCHOOL_1`, `HIGH_SCHOOL_2`, `HIGH_SCHOOL_3`, `HIGH_SCHOOL_COMPLETED`, `HIGHER_ED_INCOMPLETE`, `HIGHER_ED_COMPLETED`, `OTHER` |
| `schoolSituation` | `STUDYING`, `FINISHED` |
| `schoolType` | `PUBLIC`, `PRIVATE`, `null` |

Ao retornar `201`, a conta está ativa, o convite foi consumido e o aluno aguarda aprovação da coordenação.

```json
{
  "userId": "c1a20b66-605b-4ba8-a7b7-d876ff2f1afa",
  "approvalStatus": "PENDING"
}
```

| Status | Motivo |
|---|---|
| `400` | Corpo inválido, token desconhecido ou convite de outro tipo |
| `409` | Convite já usado, conflito ao consumir o convite ou e-mail já cadastrado |
| `410` | Convite expirado ou revogado |

## Consultar candidatura de aluno

Use o `accessToken` de um coordenador ativo no cabeçalho `Authorization`. Substitua `:studentId` pelo UUID retornado em `userId` no aceite do convite.

```bash
curl http://localhost:3000/student-applications/c1a20b66-605b-4ba8-a7b7-d876ff2f1afa \
  -H 'Authorization: Bearer <accessToken>'
```

A resposta `200` contém os dados da conta em `user` e os dados do formulário em `student`, incluindo o contato de emergência e o status da candidatura. A resposta tem o cabeçalho `Cache-Control: no-store`.

| Status | Motivo |
|---|---|
| `400` | O ID do aluno não é um UUID válido |
| `401` | JWT ausente, inválido ou expirado, ou conta do coordenador ausente, inativa ou sem o papel de coordenador |
| `403` | O papel no JWT não permite consultar candidaturas |
| `404` | Candidatura do aluno não encontrada (`STUDENT_APPLICATION_NOT_FOUND`) |

## Aprovar candidatura de aluno

Use o `accessToken` de um coordenador ativo no cabeçalho `Authorization`. Substitua `:studentId` pelo UUID retornado em `userId` no aceite do convite. A requisição dispensa corpo.

```bash
curl -X POST http://localhost:3000/student-applications/c1a20b66-605b-4ba8-a7b7-d876ff2f1afa/approve \
  -H 'Authorization: Bearer <accessToken>'
```

A candidatura deve estar em `PENDING`. A aprovação registra o coordenador e a data da decisão. A resposta `200` tem o cabeçalho `Cache-Control: no-store`.

```json
{
  "studentId": "c1a20b66-605b-4ba8-a7b7-d876ff2f1afa",
  "approvalStatus": "APPROVED"
}
```

| Status | Motivo |
|---|---|
| `400` | ID do aluno fora do formato UUID (`BAD_REQUEST`) |
| `401` | JWT ausente, inválido ou expirado, ou conta do coordenador ausente, inativa ou sem o papel de coordenador |
| `403` | O papel no JWT não permite aprovar candidaturas |
| `404` | Candidatura do aluno não encontrada (`STUDENT_APPLICATION_NOT_FOUND`) |
| `409` | A candidatura já foi decidida (`INVALID_STATUS_TRANSITION`) |

## Rejeitar candidatura de aluno

Use o `accessToken` de um coordenador ativo no cabeçalho `Authorization`. Substitua `:studentId` pelo UUID retornado em `userId` no aceite do convite. O campo `reason` é obrigatório e deve conter texto além de espaços em branco.

```bash
curl -X POST http://localhost:3000/student-applications/c1a20b66-605b-4ba8-a7b7-d876ff2f1afa/reject \
  -H 'Content-Type: application/json' \
  -H 'Authorization: Bearer <accessToken>' \
  -d '{"reason":"Os dados apresentados pertencem a outra pessoa."}'
```

A candidatura deve estar em `PENDING`. A rejeição é definitiva e registra o motivo, o coordenador e a data da decisão. A resposta `200` tem o cabeçalho `Cache-Control: no-store`.

```json
{
  "studentId": "c1a20b66-605b-4ba8-a7b7-d876ff2f1afa",
  "approvalStatus": "REJECTED"
}
```

| Status | Motivo |
|---|---|
| `400` | ID do aluno fora do formato UUID (`BAD_REQUEST`) ou motivo ausente, em branco ou fora do tipo texto (`INVALID_STUDENT`) |
| `401` | JWT ausente, inválido ou expirado, ou conta do coordenador ausente, inativa ou sem o papel de coordenador |
| `403` | O papel no JWT não permite rejeitar candidaturas |
| `404` | Candidatura do aluno não encontrada (`STUDENT_APPLICATION_NOT_FOUND`) |
| `409` | A candidatura já foi decidida (`INVALID_STATUS_TRANSITION`) |

## Solicitar correção de candidatura de aluno

Use o `accessToken` de um coordenador ativo no cabeçalho `Authorization`. Substitua `:studentId` pelo UUID retornado em `userId` no aceite do convite. A candidatura deve estar em `PENDING`. Envie em `fields` uma lista com pelo menos um campo a liberar para correção.

```bash
curl -X POST http://localhost:3000/student-applications/c1a20b66-605b-4ba8-a7b7-d876ff2f1afa/request-correction \
  -H 'Content-Type: application/json' \
  -H 'Authorization: Bearer <accessToken>' \
  -d '{"fields":["schoolName","emergencyContact.phone"]}'
```

| Dados | Campos aceitos em `fields` |
|---|---|
| Conta do aluno | `name` (nome completo) |
| Formulário do aluno | `birthDate`, `educationLevel`, `schoolName`, `schoolSituation`, `schoolType` |
| Contato de emergência | `emergencyContact.name`, `emergencyContact.relationship`, `emergencyContact.phone`, `emergencyContact.isGuardian` |

Cada campo do contato de emergência é selecionado individualmente. Se a lista incluir um campo fora da tabela, a API rejeita a solicitação inteira.

Ao retornar `201`, a candidatura passa para `CORRECTION_REQUESTED`. O token de correção expira em sete dias, e a resposta tem o cabeçalho `Cache-Control: no-store`.

```json
{
  "correctionRequestId": "47eec0c3-d83c-46b5-a893-98be89fb85a1",
  "studentId": "c1a20b66-605b-4ba8-a7b7-d876ff2f1afa",
  "approvalStatus": "CORRECTION_REQUESTED",
  "token": "<token-de-correcao>",
  "expiresAt": "2026-12-16T12:00:00.000Z"
}
```

| Status | Motivo |
|---|---|
| `400` | ID do aluno fora do formato UUID (`BAD_REQUEST`) ou lista de campos ausente, vazia ou com campo inválido (`INVALID_STUDENT`) |
| `401` | JWT ausente, inválido ou expirado, ou conta do coordenador ausente, inativa ou sem o papel de coordenador |
| `403` | O papel no JWT não permite solicitar correções |
| `404` | Candidatura do aluno não encontrada (`STUDENT_APPLICATION_NOT_FOUND`) |
| `409` | A candidatura está fora de `PENDING` (`INVALID_STATUS_TRANSITION`) |

## Consultar formulário de correção

Envie o token retornado pela solicitação de correção como `Authorization: Bearer <token-de-correcao>`. O token de correção autoriza o acesso ao formulário sem login.

```bash
curl http://localhost:3000/student-applications/correction/form \
  -H 'Authorization: Bearer <token-de-correcao>'
```

A resposta `200` apresenta os dados atuais do formulário em `form`, os campos que o coordenador liberou em `fields` e a validade do token em `expiresAt`. A consulta preserva o token para o reenvio. A resposta tem o cabeçalho `Cache-Control: no-store`.

```json
{
  "fields": ["schoolName", "emergencyContact.phone"],
  "expiresAt": "2026-12-16T12:00:00.000Z",
  "form": {
    "name": "Maria Silva",
    "birthDate": "2005-01-01",
    "educationLevel": "HIGH_SCHOOL_3",
    "schoolName": "Escola Estadual",
    "schoolSituation": "STUDYING",
    "schoolType": "PUBLIC",
    "emergencyContact": {
      "name": "Joana Silva",
      "relationship": "mãe",
      "phone": "81988887777",
      "isGuardian": true
    }
  }
}
```

| Status | Motivo |
|---|---|
| `410` | Token ausente, inválido, expirado ou já utilizado, ou candidatura fora de `CORRECTION_REQUESTED` (`STUDENT_APPLICATION_CORRECTION_UNAVAILABLE`) |

## Enviar correção de candidatura

Use o mesmo token de correção no cabeçalho `Authorization`. Envie em `changes` apenas os campos que deseja corrigir e que foram liberados. Para o contato de emergência, use a chave com ponto, como `emergencyContact.phone`. Quando a correção incluir `name`, informe o nome completo. Para `birthDate`, use `YYYY-MM-DD`.

```bash
curl -X POST http://localhost:3000/student-applications/correction/submit \
  -H 'Content-Type: application/json' \
  -H 'Authorization: Bearer <token-de-correcao>' \
  -d '{"changes":{"schoolName":"Escola Estadual Recife","emergencyContact.phone":"81977776666"}}'
```

Ao retornar `200`, a API salva as correções, consome o token e devolve a candidatura a `PENDING`. A resposta tem o cabeçalho `Cache-Control: no-store`.

```json
{
  "studentId": "c1a20b66-605b-4ba8-a7b7-d876ff2f1afa",
  "approvalStatus": "PENDING"
}
```

| Status | Motivo |
|---|---|
| `400` | Alterações ausentes ou vazias, campo bloqueado ou valor inválido |
| `410` | Token ausente, inválido, expirado ou já utilizado, ou candidatura fora de `CORRECTION_REQUESTED` (`STUDENT_APPLICATION_CORRECTION_UNAVAILABLE`) |

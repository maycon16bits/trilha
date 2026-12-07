# Rotas da API

| Método e rota | Acesso | Resposta de sucesso |
|---|---|---|
| `GET /health` | Público | `200` com o status da API e do banco |
| `POST /auth/login` | Público | `200` com `accessToken` |
| `POST /invitations` | Coordenador ativo com perfil de equipe | `201` com `invitationId`, `token` e `expiresAt` |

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

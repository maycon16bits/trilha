const { once } = require("node:events");
const { createServer } = require("node:http");
const { Client } = require("pg");

// A limpeza só pode atingir o serviço db-test, independentemente do .env da aplicação.
const databaseUrl = "postgresql://trilha_test:trilha_test@127.0.0.1:5433/trilha_test";

module.exports = async function setupIntegration() {
  const database = new Client({ connectionString: databaseUrl, connectionTimeoutMillis: 5000 });
  let handler;
  const server = createServer((request, response) => {
    if (handler) return handler(request, response);
    response.writeHead(503).end();
  });

  try {
    await database.connect();
    const {
      rows: [target],
    } = await database.query(`
      SELECT current_database() AS name, to_regclass('public.users') IS NOT NULL AS has_users,
             pg_try_advisory_lock(5433) AS locked
    `);
    if (target.name !== "trilha_test") {
      throw new Error("A limpeza só é permitida no banco trilha_test.");
    }
    if (!target.has_users) {
      throw new Error("A tabela public.users não existe em trilha_test. Rode npm run db:test:prepare -w apps/api.");
    }
    if (!target.locked) throw new Error("Outra execução está usando o banco trilha_test.");

    const { rows } = await database.query(`
      SELECT format('%I.%I', schemaname, tablename) AS name
      FROM pg_tables
      WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'
    `);
    const tables = rows.map((row) => row.name).join(", ");
    const clearRows = async () => {
      await database.query(`TRUNCATE TABLE ${tables} RESTART IDENTITY`);
    };

    server.listen(0, "127.0.0.1");
    await once(server, "listening");

    globalThis.integration = {
      databaseUrl,
      baseURL: `http://127.0.0.1:${server.address().port}`,
      clearRows,
      setApp(app) {
        handler = app;
      },
      async close() {
        try {
          await new Promise((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
        } finally {
          try {
            await clearRows();
          } finally {
            await database.end();
          }
        }
      },
    };
  } catch (error) {
    if (server.listening) server.close();
    await database.end();
    throw error;
  }
};

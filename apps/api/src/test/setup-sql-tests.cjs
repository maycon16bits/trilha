const { execFileSync } = require("node:child_process");
const { dirname, resolve } = require("node:path");
const { Client } = require("pg");
const { bin } = require("prisma/package.json");

const prismaCli = resolve(dirname(require.resolve("prisma/package.json")), bin.prisma);

const server = "postgresql://trilha_test:trilha_test@127.0.0.1:5433";
const databaseUrl = `${server}/trilha_test`;
process.env.TEST_DATABASE_URL = databaseUrl;
process.env.DATABASE_URL = databaseUrl;

const admin = new Client({ connectionString: `${server}/postgres`, connectionTimeoutMillis: 5000 });
let locked = false;
let ready = false;

async function clearRows() {
  if (!ready) return;

  const database = new Client({ connectionString: databaseUrl, connectionTimeoutMillis: 5000 });
  await database.connect();
  try {
    const { rows } = await database.query(`
      SELECT format('%I.%I', schemaname, tablename) AS name
      FROM pg_tables
      WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'
    `);
    if (rows.length > 0) {
      await database.query(`TRUNCATE TABLE ${rows.map((row) => row.name).join(", ")} RESTART IDENTITY CASCADE`);
    }
  } finally {
    await database.end();
  }
}

beforeAll(async () => {
  await admin.connect();
  // Serialize suites that share the test database, even across Jest processes.
  const { rows } = await admin.query("SELECT pg_try_advisory_lock(5433) AS locked");
  locked = rows[0].locked;
  if (!locked) {
    throw new Error("Another SQL test suite is using trilha_test");
  }

  await admin.query("DROP DATABASE IF EXISTS trilha_test WITH (FORCE)");
  await admin.query("CREATE DATABASE trilha_test");
  execFileSync(process.execPath, [prismaCli, "migrate", "deploy", "--config", "prisma7.config.ts"], {
    cwd: resolve(__dirname, "../.."),
    env: { ...process.env, DATABASE_URL: databaseUrl },
    stdio: "inherit",
    timeout: 45_000,
  });
  ready = true;
}, 60_000);

beforeEach(clearRows);
afterEach(clearRows);

afterAll(async () => {
  try {
    if (locked) {
      await admin.query("DROP DATABASE IF EXISTS trilha_test WITH (FORCE)");
    }
  } finally {
    await admin.end();
  }
}, 15_000);

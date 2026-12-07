import { Client } from "pg";

describe("SQL test database", () => {
  it.each([1, 2])("starts with an empty migrated database (run %i)", async () => {
    const connectionString = process.env.TEST_DATABASE_URL;
    if (!connectionString) {
      throw new Error("TEST_DATABASE_URL was not configured by the integration test setup");
    }

    const database = new Client({ connectionString, connectionTimeoutMillis: 5000 });
    await database.connect();

    try {
      const { rows } = await database.query<{ name: string }>("SELECT current_database() AS name");
      expect(rows[0]?.name).toBe("trilha_test");

      const users = await database.query("SELECT id FROM users");
      expect(users.rows).toHaveLength(0);

      const inserted = await database.query(
        "INSERT INTO users (role, name, email, password_hash, phone) VALUES ($1, $2, $3, $4, $5) RETURNING id",
        ["STUDENT", "SQL Test User", "sql-test@example.com", "test-password-hash", "81999999999"],
      );
      expect(inserted.rows).toHaveLength(1);
    } finally {
      await database.end();
    }
  });
});

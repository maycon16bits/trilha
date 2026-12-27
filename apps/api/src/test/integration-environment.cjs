const { TestEnvironment } = require("jest-environment-node");

// Cada arquivo do Jest tem seu próprio contexto. O servidor e a conexão de limpeza são únicos na execução em série.
module.exports = class IntegrationEnvironment extends TestEnvironment {
  async setup() {
    await super.setup();
    if (!globalThis.integration) throw new Error("Execute os testes de integração com --runInBand.");
    const { baseURL, databaseUrl, clearRows, setApp } = globalThis.integration;
    this.global.process.env.TEST_API_URL = baseURL;
    this.global.process.env.TEST_DATABASE_URL = databaseUrl;
    this.global.process.env.DATABASE_URL = databaseUrl;
    this.global.integration = { clearRows, setApp };
  }

  async teardown() {
    globalThis.integration?.setApp(null);
    await super.teardown();
  }
};

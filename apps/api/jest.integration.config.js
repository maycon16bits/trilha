const baseConfig = require("./jest.config");

module.exports = {
  ...baseConfig,
  testMatch: ["<rootDir>/src/http/controllers/**/*.integration.spec.ts"],
  testPathIgnorePatterns: ["/node_modules/"],
  globalSetup: "<rootDir>/src/test/setup-sql-tests.cjs",
  globalTeardown: "<rootDir>/src/test/teardown-sql-tests.cjs",
  testEnvironment: "<rootDir>/src/test/integration-environment.cjs",
  setupFilesAfterEnv: ["<rootDir>/src/test/integration-api.ts"],
};

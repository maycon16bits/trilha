const baseConfig = require("./jest.config");

module.exports = {
  ...baseConfig,
  testMatch: ["**/*.integration.spec.ts"],
  testPathIgnorePatterns: ["/node_modules/"],
  setupFilesAfterEnv: ["<rootDir>/src/test/setup-sql-tests.cjs"],
};

module.exports = async function teardownIntegration() {
  await globalThis.integration.close();
  delete globalThis.integration;
};

#!/usr/bin/env node
/**
 * Builds workspaces for the CLI contract tests with @http-forge/core's own
 * storage, so the files match what the extension and MCP server write.
 *
 *   node test-fixtures.js diagnose <workspace>
 *     Suite "Auth chain": Login (post-response script sets {{token}}) ->
 *     Profile (sends Bearer {{token}}) -> Health. Four persisted runs; Login and
 *     Profile fail in every run, Health alternates pass/fail/pass/fail.
 *     Prints { suiteId, runId } of the last run.
 *
 *   node test-fixtures.js proposals <workspace>
 *     Collection "Users" with two requests both named "Get User", plus two
 *     pending proposals registered the way MCP tools register them: a
 *     structural improvement renaming the second request, and an assertion
 *     repair. Prints { collectionId, structuralId, assertionId }.
 */

const {
  createNodeContainer,
  proposalRegistryDirectory,
  ResultStorageService,
  SharedProposalRegistry,
} = require('@http-forge/core');

const [mode, workspace] = process.argv.slice(2);
if (!workspace || (mode !== 'diagnose' && mode !== 'proposals')) {
  console.error('Usage: node test-fixtures.js <diagnose|proposals> <workspace>');
  process.exit(2);
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function result(request, passed, status) {
  return {
    requestId: request.id,
    name: request.name,
    passed,
    duration: 12,
    collectionName: 'Auth',
    executedRequest: { method: request.method, url: request.url, headers: {}, query: {}, params: {}, body: null },
    response: { status, statusText: '', headers: {}, body: passed ? '{"ok":true}' : '{"error":"denied"}', time: 12, size: 20 },
    assertions: [{ name: 'status is 2xx', passed, message: passed ? undefined : `expected 2xx, got ${status}` }],
  };
}

async function buildDiagnose(container) {
  const collection = await container.collection.createCollection('Auth');
  const login = await container.collection.createRequest({
    collectionId: collection.id,
    name: 'Login',
    method: 'POST',
    url: 'http://127.0.0.1:9/login',
    scripts: { postResponse: "pm.environment.set('token', pm.response.json().token);" },
  });
  const profile = await container.collection.createRequest({
    collectionId: collection.id,
    name: 'Profile',
    method: 'GET',
    url: 'http://127.0.0.1:9/profile',
    headers: [{ key: 'Authorization', value: 'Bearer {{token}}', enabled: true }],
  });
  const health = await container.collection.createRequest({
    collectionId: collection.id,
    name: 'Health',
    method: 'GET',
    url: 'http://127.0.0.1:9/health',
  });

  const temp = await container.testSuite.createTempSuiteFromCollection(collection.id);
  const suite = await container.testSuite.saveTempSuite(temp, 'Auth chain');

  const storage = new ResultStorageService(container.config);
  const config = { iterations: 1, stopOnError: false, delayBetweenRequests: 0 };
  let runId;
  for (const healthPasses of [true, false, true, false]) {
    runId = await storage.initializeRun(suite.id, suite.name, 'dev', config, { targetType: 'suite', targetName: suite.name });
    await storage.saveResult(1, result(login, false, 401));
    await storage.saveResult(1, result(profile, false, 401));
    await storage.saveResult(1, result(health, healthPasses, healthPasses ? 200 : 503));
    await storage.finalizeRun('completed', false);
    await sleep(25); // distinct run ids and start times
  }
  return { suiteId: suite.id, runId };
}

async function buildProposals(container) {
  const collection = await container.collection.createCollection('Users');
  await container.collection.createRequest({
    collectionId: collection.id, name: 'Get User', method: 'GET', url: 'http://127.0.0.1:9/users/1',
  });
  const second = await container.collection.createRequest({
    collectionId: collection.id, name: 'Get User', method: 'GET', url: 'http://127.0.0.1:9/users/2',
  });
  const registry = new SharedProposalRegistry({ directory: proposalRegistryDirectory(workspace) });
  const structural = registry.register({
    kind: 'structural_improvement',
    target: { collectionId: collection.id, collection: collection.name },
    preview: 'Give the second "Get User" request a distinct name.',
    artifact: [{ type: 'rename', targetId: second.id, description: 'Duplicate name', proposedValue: 'Get User 2' }],
    validation: { valid: true },
    evidence: [`collection:${collection.id}`],
  });
  const assertion = registry.register({
    kind: 'assertion_repair',
    target: { collectionId: collection.id, requestId: second.id },
    preview: 'Accept 200 or 304 from the user lookup.',
    artifact: { script: "pm.test('status', () => pm.expect([200, 304]).to.include(pm.response.code));" },
    validation: { valid: true },
  });
  return { collectionId: collection.id, secondRequestId: second.id, structuralId: structural.id, assertionId: assertion.id };
}

(async () => {
  const container = createNodeContainer(workspace);
  const output = mode === 'diagnose' ? await buildDiagnose(container) : await buildProposals(container);
  process.stdout.write(JSON.stringify(output) + '\n');
  process.exit(0);
})().catch((error) => {
  console.error(error);
  process.exit(1);
});

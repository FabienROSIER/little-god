import assert from "node:assert/strict";
import { appendFileSync, readFileSync } from "node:fs";

const [mode, file] = process.argv.slice(2);
const env = process.env;
const shardCount = 4;
const checkedSite = {
  run: env.GITHUB_RUN_ID,
  attempt: env.GITHUB_RUN_ATTEMPT,
  sha: env.GITHUB_SHA,
  hash: env.DIST_HASH,
};
const expectedPreview = "http://127.0.0.1:4173/little-god/";

function testIds(ids) {
  assert.ok(Array.isArray(ids) && ids.length > 0, "Empty test inventory");
  assert.ok(ids.every(id => typeof id === "string" && id.length > 0), "Invalid test ID");
  assert.equal(new Set(ids).size, ids.length, "Duplicate test ID");
  return ids.sort();
}

function collect(report, requirePass) {
  function walk(suites) {
    return suites.flatMap(suite => [
      ...(suite.specs ?? []).flatMap(spec => spec.tests.map(test => {
        assert.ok(spec.id, "Missing Playwright spec ID");
        const id = JSON.stringify([spec.id, test.projectId]);
        if (requirePass) {
          assert.equal(test.expectedStatus, "passed", `Unexpected skip/expected failure: ${id}`);
          assert.equal(test.status, "expected", `Test did not pass: ${id}`);
          assert.equal(test.results.length, 1, `Unexpected retry or no run: ${id}`);
          assert.equal(test.results[0].status, "passed", `Test did not pass its only run: ${id}`);
          assert.equal(test.results[0].retry, 0, `Unexpected retry: ${id}`);
        }
        return id;
      })),
      ...walk(suite.suites ?? []),
    ]);
  }
  assert.equal(report.errors.length, 0, "Playwright reported global errors");
  assert.equal(report.config.workers, 1, "Each browser job must use one worker");
  assert.equal(report.config.webServer?.url, expectedPreview, "Tests must serve the local dist");
  assert.ok(report.config.filteredProjects.length > 0, "No project selected");
  assert.ok(report.config.filteredProjects.every(p => p.use.baseURL === expectedPreview), "A project tests a different site");
  assert.ok(report.config.filteredProjects.every(p => p.retries === 0), "Test retries must remain disabled");
  return testIds(walk(report.suites));
}

function output(name, value) {
  appendFileSync(env.GITHUB_OUTPUT, `${name}=${JSON.stringify(value)}\n`);
}

assert.match(checkedSite.run ?? "", /^\d+$/);
assert.match(checkedSite.attempt ?? "", /^[1-9]\d*$/);
assert.match(checkedSite.sha ?? "", /^[0-9a-f]{40}$/);
assert.match(checkedSite.hash ?? "", /^[0-9a-f]{64}$/);

if (mode === "inventory") {
  const report = JSON.parse(readFileSync(file, "utf8"));
  assert.ok(!report.config.shard, "Expected the full unsharded inventory");
  const ids = collect(report, false);
  console.log(`Collected ${ids.length} exact test IDs`);
  output("inventory", { ...checkedSite, ids });
} else if (mode === "shard") {
  const report = JSON.parse(readFileSync(file, "utf8"));
  const shard = Number(env.SHARD);
  assert.ok(Number.isInteger(shard) && shard >= 1 && shard <= shardCount, "Unexpected shard");
  assert.deepEqual(report.config.shard, { current: shard, total: shardCount });
  const ids = collect(report, true);
  assert.equal(report.stats.expected, ids.length, "Not all listed tests passed");
  for (const field of ["flaky", "unexpected", "skipped"])
    assert.equal(report.stats[field], 0, `Unexpected test count for ${field}`);
  console.log(`Shard ${shard}/${shardCount} passed ${ids.length} tests on ${checkedSite.hash}`);
  output("proof", { ...checkedSite, shard, total: shardCount, ids });
} else if (mode === "gate") {
  const { ids: listed, ...inventorySite } = JSON.parse(env.INVENTORY);
  assert.deepEqual(inventorySite, checkedSite, "Stale inventory or different site");
  const inventory = testIds(listed);
  const shards = Array.from({ length: shardCount }, (_, i) => i + 1).map(shard => {
    const { ids, ...site } = JSON.parse(env[`BROWSER_PROOF_${shard}`]);
    assert.deepEqual(site, { ...checkedSite, shard, total: shardCount }, "Stale proof or different site");
    return testIds(ids);
  });
  assert.deepEqual(testIds(shards.flat()), inventory, "Shards do not cover the full suite exactly");
  console.log(`All ${shardCount} shards passed: ${shards.map(ids => ids.length).join(" + ")} = ${inventory.length} tests, dist ${checkedSite.hash}`);
} else {
  throw new Error(`Unknown verification mode: ${mode}`);
}

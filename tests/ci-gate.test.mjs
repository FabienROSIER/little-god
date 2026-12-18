import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const verifier = fileURLToPath(new URL("../.github/scripts/verify-e2e.mjs", import.meta.url));
const preview = "http://127.0.0.1:4173/little-god/";
function sample(ids, shard = null) {
  return {
    config: { shard, workers: 1, webServer: { url: preview }, filteredProjects: [{ retries: 0, use: { baseURL: preview } }] },
    errors: [],
    stats: { expected: ids.length, unexpected: 0, skipped: 0, flaky: 0 },
    suites: [{ specs: ids.map(id => ({
      id, tests: [{ projectId: "local", expectedStatus: "passed", status: "expected", results: [{ status: "passed", retry: 0 }] }],
    })) }],
  };
}
function fixture(t) {
  const privateDir = mkdtempSync(join(tmpdir(), "lg-ci-gate-"));
  t.after(() => rmSync(privateDir, { recursive: true, force: true }));
  let seq = 0;
  const site = {
    GITHUB_RUN_ID: "12345", GITHUB_RUN_ATTEMPT: "2",
    GITHUB_SHA: "a".repeat(40), DIST_HASH: "b".repeat(64),
  };
  function run(mode, report, env = {}) {
    const input = join(privateDir, "input-" + seq);
    const output = join(privateDir, "output-" + seq++);
    if (report) writeFileSync(input, JSON.stringify(report));
    const result = spawnSync(process.execPath, [verifier, mode, input], {
      env: { ...process.env, ...site, ...env, GITHUB_OUTPUT: output }, encoding: "utf8",
    });
    assert.ifError(result.error);
    return result.status === 0 && mode !== "gate"
      ? { ...result, proof: JSON.parse(readFileSync(output, "utf8").split("=").slice(1).join("=")) }
      : result;
  }
  const ids = ["a", "b", "c", "d", "e", "f", "g", "h"];
  const inventory = run("inventory", sample(ids)).proof;
  assert.equal(inventory.attempt, "2");
  const proofs = Array.from({ length: 4 }, (_, i) => run(
    "shard", sample(ids.slice(i * 2, i * 2 + 2), { current: i + 1, total: 4 }),
    { SHARD: String(i + 1) },
  ).proof);
  assert.ok(proofs.every(p => p.attempt === "2" && p.total === 4));
  const proofVars = Object.fromEntries(proofs.map((p, i) => ["BROWSER_PROOF_" + (i + 1), JSON.stringify(p)]));
  const gate = (overrides = {}) => run("gate", null, {
    INVENTORY: JSON.stringify(inventory), ...proofVars, ...overrides,
  });
  return { run, gate, inventory, proofs };
}

test("Le gate exige les quatre parts exactes de cette tentative", (t) => {
  const { gate, inventory, proofs } = fixture(t);
  const good = gate();
  assert.equal(good.status, 0, good.stderr);
  const proof4 = proofs[3];
  for (const change of [
    { attempt: "1" }, { run: "12346" }, { sha: "c".repeat(40) },
    { hash: "d".repeat(64) }, { total: 2 }, { shard: 3 },
    { ids: proof4.ids.slice(1) }, { ids: [...proof4.ids, proofs[0].ids[0]] },
  ]) assert.notEqual(gate({ BROWSER_PROOF_4: JSON.stringify({ ...proof4, ...change }) }).status, 0);
  assert.notEqual(gate({ BROWSER_PROOF_4: "" }).status, 0);
  assert.match(gate({ INVENTORY: JSON.stringify({ ...inventory, attempt: "1" }) }).stderr, /Stale inventory/);
  assert.match(gate({ GITHUB_RUN_ATTEMPT: "3" }).stderr, /Stale inventory/);
});

test("Un shard refuse skip, retry et autre site", (t) => {
  const { run } = fixture(t);
  for (const change of [
    p => { p.suites[0].specs[0].tests[0].expectedStatus = "skipped"; },
    p => { p.suites[0].specs[0].tests[0].results[0].retry = 1; },
    p => { p.config.filteredProjects[0].retries = 1; },
    p => { p.config.filteredProjects[0].use.baseURL = "https://example.invalid/"; },
    p => { p.config.shard.total = 2; },
  ]) {
    const p = sample(["e"], { current: 3, total: 4 });
    change(p);
    const refused = run("shard", p, { SHARD: "3" });
    assert.notEqual(refused.status, 0);
    assert.equal(refused.proof, undefined);
  }
});

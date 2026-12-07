import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { scope, verifyReport } from "../scripts/release.mjs";

// Synthetic receipts exercise the gate only. They are never release evidence.
const commit = "a".repeat(40);
function fixture() {
  return { schema: 1, repository: "xulytiengviet/kifa", commit, assessor: "test fixture",
    assessedAt: "2024-01-01T00:00:00Z", cases: scope.map(id => ({ id, status: "pass", evidence: "test:" + id })), findings: [] };
}
function receipt(report) {
  const bytes = Buffer.from(JSON.stringify(report));
  return [bytes, createHash("sha256").update(bytes).digest("hex"), commit];
}
test("the release CLI exits closed when no assessment was supplied", () => {
  const script = fileURLToPath(new URL("../scripts/release.mjs", import.meta.url));
  for (const mode of ["check", "pages"]) {
    const out = spawnSync(process.execPath, [script, mode], { encoding: "utf8" });
    assert.equal(out.status, 1);
    assert.match(out.stderr, /release blocked/);
  }
});
test("a full synthetic receipt verifies only against the pinned bytes and commit", () => {
  const args = receipt(fixture());
  assert.equal(verifyReport(...args).passed, scope.length);
  assert.throws(() => verifyReport(args[0], undefined, commit), /trusted/);
  assert.throws(() => verifyReport(Buffer.concat([args[0], Buffer.from("\n")]), args[1], commit), /digest/);
  assert.throws(() => verifyReport(args[0], args[1], "b".repeat(40)), /commit/);
});
test("missing, duplicated, unassessed or failed cases and unresolved findings block release", () => {
  for (const edit of [
    r => r.cases.pop(), r => r.cases.push(r.cases[0]), r => { r.cases[0].status = "skip"; },
    r => r.cases.push({ id: "extra", status: "fail", evidence: "test" }), r => { r.cases[0].evidence = " "; },
    r => r.findings.push({ id: "test", status: "open" }), r => r.findings.push({ id: "test", status: "closed" }),
    r => { r.repository = "example/repository"; }, r => { r.assessor = ""; },
    r => { r.assessedAt = "invalid"; }, r => { r.assessedAt = "2999-01-01T00:00:00Z"; }
  ]) {
    const report = fixture(); edit(report);
    assert.throws(() => verifyReport(...receipt(report)));
  }
});
test("an additional assessed case and closed retested finding count towards the agreed scope", () => {
  const report = fixture();
  report.cases.push({ id: "extra", status: "pass", evidence: "test:extra" });
  report.findings.push({ id: "test", status: "closed", retestEvidence: "test:retest" });
  assert.equal(verifyReport(...receipt(report)).passed, scope.length + 1);
});

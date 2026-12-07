import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const cli = fileURLToPath(new URL("../bin/kifa.js", import.meta.url));
const call = (...args) => spawnSync(process.execPath, [cli, ...args], { encoding: "utf8" });
function run(...args) {
  const out = call(...args);
  assert.equal(out.status, 0, out.stderr);
  return out.stdout.trim();
}

test("CLI round-trips a binary file and reuses a trained JSON model", t => {
  const dir = mkdtempSync(join(tmpdir(), "kifa-test-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const frame = join(dir, "signal.ktf");
  const data = join(dir, "observations.json");
  const saved = join(dir, "fit.json");
  writeFileSync(data, JSON.stringify([[-1, -1, 0, 1], [0, 1, 1, 0]]));
  run("pack", "-1,0,+1", frame, "--mode", "huffman");
  assert.equal(run("unpack", frame), "-0+");
  const prev = readFileSync(frame);
  assert.equal(call("pack", "+", frame).status, 1);
  assert.deepEqual(readFileSync(frame), prev);
  const fit = run("train", data, "--clean", data, "--order", "2", "--weight", "0.2", "--iterations", "2");
  assert.equal(JSON.parse(fit).iterations, 2);
  writeFileSync(saved, fit);
  const decoded = JSON.parse(run("decode", "-0+", "--model", saved, "--method", "astar"));
  writeFileSync(saved, "\uFEFF" + fit, "utf16le");
  const inference = JSON.parse(run("infer", "-0+", "--model", saved));
  assert.ok(decoded.cost >= -inference.logLikelihood - 1e-12);
  assert.equal(inference.posterior.length, 3);
  assert.equal(call("decode", "1,9").status, 1);
});

test("CLI exposes all input channels and suggestions", () => {
  const ime = JSON.parse(run("ime", "tooi ye6u tieng Vidf"));
  assert.equal(ime.text, "tôi yêu tiếng Việt");
  assert.equal(JSON.parse(run("predict", "sinh", "--limit", "1"))[0].word, "viên");
});

test("CLI pack and unpack enforce explicit byte and trit budgets before writing output", t => {
  const dir = mkdtempSync(join(tmpdir(), "kifa-budget-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const frame = join(dir, "candidate.ktf");
  const low = call("pack", "-0+", frame, "--max-trits", "2");
  assert.equal(low.status, 1);
  assert.throws(() => readFileSync(frame), { code: "ENOENT" });
  run("pack", "-0+", frame, "--max-trits", "3", "--max-bytes", "14");
  assert.equal(run("unpack", frame, "--max-trits", "3", "--max-bytes", "14"), "-0+");
  assert.equal(call("unpack", frame, "--max-bytes", "13").status, 1);
  assert.equal(call("unpack", frame, "--max-trits", "2").status, 1);
  assert.equal(call("unpack", frame, "--max-bytes", "1e6").status, 1);
  assert.equal(call("unpack", dir).status, 1);
});

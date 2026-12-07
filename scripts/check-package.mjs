import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const npmCli = process.env.npm_execpath;
const dir = mkdtempSync(join(tmpdir(), "kifa-consumer-"));
function run(command, args, cwd) {
  const result = spawnSync(command, args, { cwd, encoding: "utf8" });
  if (result.error) throw result.error;
  assert.equal(result.status, 0, result.stderr || result.stdout);
  return result.stdout;
}
function npm(args, cwd) {
  if (npmCli) return run(process.execPath, [npmCli, ...args], cwd);
  if (process.platform === "win32") return run(process.execPath, [join(dirname(process.execPath), "node_modules/npm/bin/npm-cli.js"), ...args], cwd);
  return run("npm", args, cwd);
}
try {
  const [packed] = JSON.parse(npm(["pack", "./packages/codec", "--offline", "--ignore-scripts", "--json", "--pack-destination", dir], root));
  assert.deepEqual(packed.files.map(f => f.path).sort(), ["LICENSE", "README.md", "index.d.ts", "index.js", "package.json"]);
  writeFileSync(join(dir, "package.json"), JSON.stringify({ name: "kifa-qa-consumer", type: "module", private: true }));
  npm(["install", "--offline", "--ignore-scripts", "--no-audit", "--no-fund", "--package-lock=false", "./" + packed.filename], dir);
  const manifest = JSON.parse(readFileSync(join(dir, "node_modules", packed.name, "package.json"), "utf8"));
  assert.deepEqual(Object.keys(manifest.dependencies ?? {}), []);
  assert.equal(manifest.private, true);
  writeFileSync(join(dir, "consumer.mjs"), [
    'import assert from "node:assert/strict";',
    'import { FORMAT, encodeFrame, inspectFrame, frameSha256, decodeVerifiedFrame } from "@xulytiengviet/kifa-codec";',
    'const data = new Int8Array(240).fill(-1);',
    'const frame = encodeFrame(data);',
    'assert.equal(FORMAT, "KTF1"); assert.equal(inspectFrame(frame).frameBytes, 32);',
    'assert.deepEqual(await decodeVerifiedFrame(frame, await frameSha256(frame)), data);'
  ].join("\n"));
  run(process.execPath, ["consumer.mjs"], dir);
  if (process.argv.includes("--types")) {
    writeFileSync(join(dir, "types.mts"), [
      'import { encodeFrame, decodeFrame, inspectFrame, type Trit, type FrameInfo } from "@xulytiengviet/kifa-codec";',
      'const data: readonly Trit[] = [-1, 0, 1];',
      'const frame: Uint8Array = encodeFrame(data, {mode: "huffman"});',
      'const info: FrameInfo = inspectFrame(frame);',
      'const result: Int8Array = decodeFrame(frame, {maxTrits: info.tritCount});'
    ].join("\n"));
    const args = ["--strict", "--noEmit", "--module", "nodenext", "--target", "es2022", "types.mts"];
    if (process.env.KIFA_TSC) run(process.execPath, [process.env.KIFA_TSC, ...args], dir);
    else run("tsc", args, dir);
  }
  console.log("Packed and installed %s offline; verified ESM, SDK contract and %d package files.", packed.filename, packed.files.length);
} finally { rmSync(dir, { recursive: true, force: true }); }

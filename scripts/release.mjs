import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
export const scope = Object.freeze(["codec-format", "resource-limits", "frame-integrity", "cli-io",
  "web-input", "web-policy", "package", "release"]);

function requireValue(condition, message) {
  if (!condition) throw new Error(message);
}
const hasText = value => typeof value === "string" && Boolean(value.trim());

export function verifyReport(bytes, approvedDigest, commit) {
  requireValue(/^[a-fA-F0-9]{64}$/.test(approvedDigest ?? ""), "missing trusted report SHA-256");
  requireValue(createHash("sha256").update(bytes).digest("hex") === approvedDigest.toLowerCase(), "report digest mismatch");
  const report = JSON.parse(bytes.toString("utf8"));
  requireValue(report.schema === 1 && /^[a-f0-9]{40}$/.test(commit) && report.commit === commit, "report schema or Git commit mismatch");
  requireValue(report.repository === "xulytiengviet/kifa" && hasText(report.assessor), "repository or assessor missing");
  const assessed = Date.parse(report.assessedAt);
  const dated = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/;
  requireValue(dated.test(report.assessedAt) && Number.isFinite(assessed) && assessed <= Date.now(), "invalid assessment date");
  requireValue(Array.isArray(report.cases) && Array.isArray(report.findings), "missing cases or findings");
  const ids = new Set();
  for (const item of report.cases) {
    requireValue(item && hasText(item.id) && !ids.has(item.id), "missing or duplicate case ID");
    requireValue(item.status === "pass" && hasText(item.evidence), "every case needs a pass and evidence");
    ids.add(item.id);
  }
  requireValue(scope.every(id => ids.has(id)), "pentest scope incomplete");
  for (const finding of report.findings) {
    requireValue(finding && hasText(finding.id) && finding.status === "closed" && hasText(finding.retestEvidence),
      "open finding or missing retest evidence");
  }
  return { commit, passed: ids.size, assessor: report.assessor };
}

function run(command, args, capture = false) {
  const result = spawnSync(command, args, { cwd: root, encoding: "utf8", stdio: capture ? "pipe" : "inherit" });
  if (result.error) throw result.error;
  requireValue(result.status === 0, capture ? (result.stderr.trim() || command + " failed") : command + " failed");
  return capture ? result.stdout.trim() : "";
}

function main([action, reportPath, ...extra]) {
  requireValue(["check", "pages"].includes(action) && reportPath && !extra.length,
    "release blocked: provide the completed assessment report for this commit");
  const commit = run("git", ["rev-parse", "--verify", "HEAD"], true);
  requireValue(!run("git", ["status", "--porcelain", "--untracked-files=all"], true), "release requires a clean checkout");
  const result = verifyReport(readFileSync(resolve(reportPath)), process.env.KIFA_APPROVED_REPORT_SHA256, commit);
  console.log("Verified pentest report for %s (%d passed cases).", result.commit, result.passed);
  if (action === "pages") {
    run(process.execPath, ["--test"]);
    run(process.execPath, ["scripts/check-package.mjs"]);
    run(process.execPath, ["scripts/conformance.mjs"]);
    run(process.execPath, ["scripts/fuzz-codec.mjs", "1000000"]);
    run(process.execPath, ["scripts/conformance-predictive.mjs"]);
    run(process.execPath, ["scripts/fuzz-reconstruction.mjs", "100000"]);
    run(process.execPath, ["scripts/quality-gate.mjs"]);
    run(process.execPath, ["scripts/stable-gate.mjs", process.env.KIFA_READINESS_REPORT ?? ""]);
    run("git", ["push", "--atomic", "origin", commit + ":refs/heads/main", commit + ":refs/heads/gh-pages"]);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { main(process.argv.slice(2)); }
  catch (error) { console.error("KiFa:", error.message); process.exitCode = 1; }
}

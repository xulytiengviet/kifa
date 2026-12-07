// Run the release candidate under the same /kifa/ prefix as Pages, on loopback only.
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = new URL("../", import.meta.url);
const chrome = process.env.KIFA_BROWSER || "google-chrome";
const profile = await mkdtemp(join(tmpdir(), "kifa-ui-"));
let browser, timeout;
let settle, fail;
const result = new Promise((resolve, reject) => { settle = resolve; fail = reject; });
const server = createServer(async (request, response) => {
  const pathname = new URL(request.url, "http://localhost").pathname;
  if (pathname === "/__qa" && request.method === "GET") {
    response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    return response.end('<!doctype html><html lang="vi"><title>KiFa UI check</title><iframe id="app" title="KiFa"></iframe><script type="module" src="/checks.js"></script></html>');
  }
  if (pathname === "/__result" && request.method === "POST") {
    let body = "";
    for await (const chunk of request) {
      body += chunk;
      if (body.length > 2048) { response.writeHead(413).end(); return; }
    }
    response.writeHead(204).end();
    if (body === "ok") settle();
    else fail(new Error(body));
    return;
  }
  const path = pathname === "/kifa/" ? "index.html" : pathname.replace(/^\/kifa\//, "");
  const source = pathname === "/checks.js" ? new URL("scripts/browser-checks.js", root) :
    (pathname.startsWith("/kifa/") && /^(index\.html|web\/(studio\.js|universal-studio\.js|site\.css)|src\/[\w-]+\.js|vendor\/cvnss4-converter\.js|packages\/codec\/index\.js|models\/(?:vcorplus(?:-manifest|-report)?|universal-knowledge)\.json)$/.test(path) ? new URL(path, root) : null);
  if (!source || request.method !== "GET") { response.writeHead(404).end(); return; }
  try {
    const data = await readFile(source);
    const mime = source.pathname.endsWith(".html") ? "text/html" : source.pathname.endsWith(".css") ? "text/css" : source.pathname.endsWith(".json") ? "application/json" : "text/javascript";
    response.writeHead(200, { "Content-Type": mime + "; charset=utf-8" }).end(data);
  } catch { response.writeHead(404).end(); }
});
try {
  await new Promise((resolve, reject) => { server.once("error", reject); server.listen(0, "127.0.0.1", resolve); });
  const url = "http://127.0.0.1:" + server.address().port + "/__qa";
  const args = ["--headless", "--disable-gpu", "--disable-dev-shm-usage", "--disable-background-networking",
    "--no-first-run", "--user-data-dir=" + profile, "--window-size=1440,1000"];
  if (process.env.KIFA_QA_NO_SANDBOX === "1") args.push("--no-sandbox");
  browser = spawn(chrome, [...args, url], { stdio: ["ignore", "ignore", "pipe"] });
  let diagnostic = "";
  browser.stderr.on("data", data => { diagnostic = (diagnostic + data).slice(-1800); });
  browser.on("error", fail);
  browser.on("exit", code => fail(new Error("browser exited " + code + "\n" + diagnostic)));
  timeout = setTimeout(() => fail(new Error("browser timeout\n" + diagnostic)), 45000);
  await result;
  console.log("Chromium UI passed at 1280, 390 and 320 px: pulses, decoding, SDK round-trip, IME, universal exact byte reconstruction, tabs, inputs and page width.");
} finally {
  clearTimeout(timeout);
  if (browser?.pid && browser.exitCode === null && browser.signalCode === null) {
    const stopped = new Promise(resolve => browser.once("exit", resolve));
    browser.kill();
    const killTimer = setTimeout(() => browser.kill("SIGKILL"), 2000);
    await stopped;
    clearTimeout(killTimer);
  }
  server.closeAllConnections();
  server.close();
  await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 150 });
}

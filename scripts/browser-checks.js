// This module runs in the loopback QA harness, outside the application's document.
const frame = document.getElementById("app");
function check(value, label) { if (!value) throw new Error(label); }
async function render(width) {
  frame.width = String(width);
  frame.height = "900";
  const ready = new Promise(resolve => frame.addEventListener("load", resolve, { once: true }));
  frame.src = "/kifa/?width=" + width;
  await ready;
  const doc = frame.contentDocument;
  const win = frame.contentWindow;
  const id = name => doc.getElementById(name);
  const event = (control, type) => control.dispatchEvent(new win.Event(type, { bubbles: true }));
  const enter = (name, value) => { id(name).value = value; event(id(name), "input"); };
  const text = name => id(name).textContent;
  function fit() {
    check(doc.documentElement.scrollWidth <= doc.documentElement.clientWidth + 1, "horizontal overflow at " + width);
  }
  fit();
  check(doc.title.includes("KiFa") && text("pulse-result").includes("88,98"), "default pulse");
  doc.querySelector('input[value="long"]').click();
  check(text("pulse-result").includes("80,88") && doc.querySelectorAll(".estimate .trit").length === 9, "sustained pulse");
  check(text("path").length > 4 && id("scope").width > 0, "signal drawing and path");
  const initial = text("path");
  id("method").value = "dijkstra"; event(id("method"), "change");
  check(text("path") === initial, "decoder selection");
  enter("observed", "x");
  check(id("observed").getAttribute("aria-invalid") === "true" && text("path") === "—", "invalid signal");
  id("signal-reset").click();
  check(text("path") === initial, "signal reset");

  id("tab-codec").click();
  check(!id("panel-codec").hidden && id("panel-signal").hidden, "tab activation");
  check(text("codec-size") === "32 byte" && text("codec-raw") === "61 byte" && text("codec-header") === "16 byte", "full frame sizes");
  check(text("codec-status").includes("240/240"), "round trip");
  fit();
  id("codec-mode").value = "raw"; event(id("codec-mode"), "change");
  check(text("codec-size") === "61 byte", "raw selector");
  enter("codec-input", "x");
  check(id("codec-input").getAttribute("aria-invalid") === "true" && text("codec-size") === "—", "codec input");
  enter("codec-input", "");
  check(text("codec-size") === "13 byte" && text("codec-status").includes("0/0"), "empty frame");
  id("codec-reset").click();
  check(text("codec-size") === "32 byte", "codec reset");

  id("tab-codec").dispatchEvent(new win.KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
  check(doc.activeElement === id("tab-ime") && !id("panel-ime").hidden, "ArrowRight and focus");
  check(id("ime-mode").value==="plain"&&id("ime-algorithm").value==="vcor","trained model defaults");
  const deadline=Date.now()+12000;
  while(!text("vcor-status").includes("ĐÃ NẠP")&&Date.now()<deadline)await new Promise(r=>setTimeout(r,50));
  check(text("vcor-status").includes("ĐÃ NẠP")&&text("ime-detail").includes("Vcorplus-20M"),"real model loading and active inference");
  enter("typing","toi yeu tieng Viet API_v2");check(text("cqn")!=="—"&&text("cqn").includes("API_v2"),"trained inference preserves ID");
  id("ime-algorithm").value="context";event(id("ime-algorithm"),"change");enter("typing","toi yeu tieng Viet");
  check(text("cqn")==="tôi yêu tiếng Việt" && text("ime-detail").includes("Trigram mẫu"), "explicit sample control");
  enter("ime-reference","tôi yêu tiếng Việt");
  check(text("ime-score").includes("0/4"),"reference metrics");
  id("ime-mode").value = "cvss"; event(id("ime-mode"), "change"); enter("typing", "ses");
  check(text("ambiguity").includes("sẽ") && text("ambiguity").includes("soec"), "CVNSS alternatives");
  fit();
  id("tab-ime").dispatchEvent(new win.KeyboardEvent("keydown", { key: "Home", bubbles: true }));
  check(doc.activeElement === id("tab-signal") && !id("panel-signal").hidden, "Home and focus");
  enter("universal-input","hòa hoà iên yên 😀");id("universal-run").click();
  const until=Date.now()+10000;while(id("universal-run").disabled&&Date.now()<until)await new Promise(r=>setTimeout(r,50));
  check(text("universal-result").includes("Snapshot KKS1 đã xác minh")&&text("universal-result").includes("PASS")&&text("universal-output")==="hòa hoà iên yên 😀","universal byte-exact browser demo: "+text("universal-result").slice(0,300));fit();
  check(!doc.querySelector("script:not([src])") && !doc.querySelector("[style]"), "self-contained policy");
  const ids = [...doc.querySelectorAll("[id]")].map(el => el.id);
  check(new Set(ids).size === ids.length, "unique document IDs");
}
try {
  for (const width of [1280, 390, 320]) await render(width);
  await fetch("/__result", { method: "POST", body: "ok" });
} catch (error) {
  await fetch("/__result", { method: "POST", body: String(error.message) + " at " + frame.width + "px" });
}

import { DEFAULT_MODEL, createIME, formatTrits, parseTrits, recover, trainNGram } from "../src/index.js";

const byId = id => document.getElementById(id);
const signal = byId("observed");
const typing = byId("typing");
const method = byId("method");
const ime = createIME();
const reference = ["-------0000++++000----", "0000++++++000----0000", "++0000-----000+++++"];
const model = { ...DEFAULT_MODEL, weight: 0.35, ngram: trainNGram(reference.map(parseTrits), { order: 3 }) };
const canvas = byId("scope");
let traces = { observed: [], path: [] };

function drawChart() {
  const { width, height } = canvas.getBoundingClientRect();
  if (!width || !height) return;
  const density = window.devicePixelRatio || 1;
  canvas.width = Math.round(width * density);
  canvas.height = Math.round(height * density);
  const ctx = canvas.getContext("2d");
  ctx.scale(density, density);
  const left = 27, right = width - 9, top = 12, bottom = height - 23;
  const count = traces.observed.length;
  const x = i => count === 1 ? (left + right) / 2 : left + i * (right - left) / Math.max(1, count - 1);
  const y = v => bottom - (v + 1) * (bottom - top) / 2;
  ctx.font = '10px "IBM Plex Mono", Consolas, monospace';
  ctx.strokeStyle = "#34564d";
  ctx.fillStyle = "#b0c8bc";
  for (const v of [-1, 0, 1]) {
    ctx.beginPath();
    ctx.moveTo(left, y(v));
    ctx.lineTo(right, y(v));
    ctx.stroke();
    ctx.fillText(["−1", "0", "+1"][v + 1], 2, y(v) + 3);
  }
  ctx.textAlign = "center";
  const ticks = Math.min(count, width < 320 ? 4 : 6);
  for (let t = 0; t < ticks; t++) {
    const i = Math.round(t * (count - 1) / Math.max(1, ticks - 1));
    ctx.strokeStyle = "#25483e";
    ctx.beginPath();
    ctx.moveTo(x(i), top);
    ctx.lineTo(x(i), bottom);
    ctx.stroke();
    ctx.fillText(String(i + 1), x(i), height - 4);
  }
  function drawSteps(values, color, lineWidth, dash) {
    if (!values.length) return;
    ctx.strokeStyle = ctx.fillStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.setLineDash(dash);
    ctx.beginPath();
    ctx.moveTo(x(0), y(values[0]));
    for (let i = 1; i < values.length; i++) {
      const midpoint = (x(i - 1) + x(i)) / 2;
      ctx.lineTo(midpoint, y(values[i - 1]));
      ctx.lineTo(midpoint, y(values[i]));
      ctx.lineTo(x(i), y(values[i]));
    }
    ctx.stroke();
    if (values.length === 1) {
      ctx.beginPath();
      ctx.arc(x(0), y(values[0]), lineWidth * 1.4, 0, 2 * Math.PI);
      ctx.fill();
    }
  }
  drawSteps(traces.path, "#88e7b5", 3.2, []);
  drawSteps(traces.observed, "#f6bf77", 1.65, [4, 4]);
}

function showSignal() {
  const error = byId("signal-error");
  let message = "";
  let observed = [];
  try {
    observed = parseTrits(signal.value);
    if (observed.length > 256) message = "Bản thử hiển thị tối đa 256 trit. CLI hỗ trợ chuỗi dài hơn.";
  } catch {
    message = "Nhập dạng -0++ hoặc -1,0,+1,+1.";
  }
  signal.setAttribute("aria-invalid", String(Boolean(message)));
  error.textContent = message;
  error.hidden = !message;
  if (message || !observed.length) {
    traces = { observed: [], path: [] };
    byId("path").textContent = message ? "—" : "Nhập chuỗi để giải mã.";
    for (const id of ["changes", "expanded", "bytes"]) byId(id).textContent = "—";
  } else {
    const out = recover(observed, model, { method: method.value });
    traces = { observed, path: out.path };
    byId("path").textContent = formatTrits(out.path);
    byId("changes").textContent = String(out.path.filter((v, i) => observed[i] !== v).length);
    byId("expanded").textContent = String(out.expanded);
    byId("bytes").textContent = out.frame.byteLength + " byte";
  }
  drawChart();
}

function showIME() {
  const mode = byId("ime-mode").value;
  const options = { mode, correct: byId("correct").checked };
  const out = ime.restore(typing.value, options);
  byId("cqn").textContent = out.text || "—";
  byId("cvss").textContent = out.cvss || "—";
  const explanations = out.tokens.filter(t => t.cvss?.candidates.length > 1);
  const ambiguity = byId("ambiguity");
  ambiguity.textContent = explanations.map(t => t.input + " → " + t.cvss.candidates.join(" / ")).join(" · ");
  ambiguity.hidden = !explanations.length;
  const suggestions = byId("suggestions");
  const buttons = ime.predictNext(typing.value, { ...options, limit: 3 }).map(({ word }) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = word;
    b.setAttribute("aria-label", "Thêm gợi ý " + word);
    b.addEventListener("click", () => {
      const suggested = mode === "cvss" ? ime.restore(word, { mode: "unicode" }).cvss : word;
      const next = (typing.value.trimEnd() + " " + suggested).trimStart();
      if (next.length <= typing.maxLength) typing.value = next;
      showIME();
      typing.focus();
    });
    return b;
  });
  suggestions.replaceChildren(...buttons);
}

const tabs = [byId("tab-signal"), byId("tab-ime")];
function activate(tab) {
  for (const item of tabs) {
    const active = item === tab;
    item.setAttribute("aria-selected", String(active));
    item.tabIndex = active ? 0 : -1;
    byId(item.getAttribute("aria-controls")).hidden = !active;
  }
  if (tab === tabs[0]) drawChart();
}
for (const tab of tabs) {
  tab.addEventListener("click", () => activate(tab));
  tab.addEventListener("keydown", event => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const target = event.key === "Home" ? tabs[0] : event.key === "End" ? tabs[1] : tabs[1 - tabs.indexOf(tab)];
    activate(target);
    target.focus();
  });
}
byId("try-ime").addEventListener("click", () => {
  activate(tabs[1]);
  byId("thu-nghiem").scrollIntoView({ block: "nearest" });
  typing.focus({ preventScroll: true });
});
signal.addEventListener("input", showSignal);
method.addEventListener("change", showSignal);
byId("signal-reset").addEventListener("click", () => {
  signal.value = signal.defaultValue;
  method.value = "astar";
  showSignal();
});
typing.addEventListener("input", showIME);
for (const id of ["ime-mode", "correct"]) byId(id).addEventListener("change", showIME);
byId("ime-reset").addEventListener("click", () => {
  typing.value = typing.defaultValue;
  byId("ime-mode").value = "auto";
  byId("correct").checked = false;
  showIME();
});
new ResizeObserver(drawChart).observe(canvas.parentElement);
showSignal();
showIME();

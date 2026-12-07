import { DEFAULT_MODEL, createIME, createContextIME, KiFa, readVerifiedModel, evaluateText, decode, formatTrits, forwardBackward, parseTrits, recover, trainNGram } from "../src/index.js";
import { decodeFrame, encodeFrame, inspectFrame } from "../packages/codec/index.js";

const byId = id => document.getElementById(id);
const signal = byId("observed");
const typing = byId("typing");
const method = byId("method");
const ime = createIME();
const contextIME = createContextIME();
let vcor=null, loading=null;
const EXPECTED_VCOR_SHA="6f5a03f8df70b3439027b907630ef9607ba9c764d67ab32fd3bbf7f8c71db0c3";
const MAX_MODEL=24*1024*1024;
const reference = ["-------0000++++000----", "0000++++++000----0000", "++0000-----000+++++"];
const model = { ...DEFAULT_MODEL, weight: 0.35, ngram: trainNGram(reference.map(parseTrits), { order: 3 }) };
const canvas = byId("scope");
let traces = { observed: [], path: [] };
const percent = new Intl.NumberFormat("vi", { style: "percent", maximumFractionDigits: 2 });

function showPulse() {
  const short = document.querySelector('input[name="pulse"]:checked').value === "short";
  const observed = parseTrits(short ? "--0--" : "---000---");
  const mid = Math.floor(observed.length / 2);
  const { path } = decode(observed, DEFAULT_MODEL);
  const probability = forwardBackward(observed, DEFAULT_MODEL).posterior[mid][path[mid] + 1];
  const grid = byId("pulse-grid");
  grid.replaceChildren();
  for (const [title, className, values] of [["Quan sát", "observation", observed], ["Suy ra", "estimate", path]]) {
    const label = document.createElement("span");
    label.textContent = title;
    const cells = document.createElement("div");
    cells.className = "pulse-row " + className;
    values.forEach((v, i) => {
      const cell = document.createElement("span");
      cell.className = i === mid ? "trit center" : "trit";
      cell.textContent = ["−1", "0", "+1"][v + 1];
      cells.append(cell);
    });
    grid.append(label, cells);
  }
  byId("pulse-result").textContent = (short ? "Xung đơn được làm phẳng." : "Đoạn ba mẫu 0 được giữ lại.") +
    " Tại mẫu " + (mid + 1) + ", xác suất hậu nghiệm của mức " + ["−1", "0", "+1"][path[mid] + 1] +
    " là " + percent.format(probability) + ".";
}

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
  ctx.strokeStyle = "#506276";
  ctx.fillStyle = "#cad7e3";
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
    ctx.strokeStyle = "#354759";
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
  drawSteps(traces.path, "#81e1ee", 3.2, []);
  drawSteps(traces.observed, "#ffd285", 1.65, [4, 4]);
}

function showSignal() {
  const error = byId("signal-error");
  let message = "";
  let observed = [];
  try {
    if (signal.value.length > signal.maxLength) throw new RangeError("length");
    observed = parseTrits(signal.value);
    if (observed.length > 256) message = "Bản thử hiển thị tối đa 256 trit. CLI hỗ trợ chuỗi dài hơn.";
  } catch {
    message = "Nhập tối đa 256 trit, dạng -0++ hoặc -1,0,+1,+1.";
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
  const ambiguity = byId("ambiguity");
  if (typing.value.length > typing.maxLength) {
    typing.setAttribute("aria-invalid", "true");
    byId("cqn").textContent = byId("cvss").textContent = "—";
    byId("suggestions").replaceChildren();
    ambiguity.textContent = "Bàn thử nhận tối đa " + typing.maxLength + " ký tự.";
    ambiguity.hidden = false;
    byId("ime-detail").textContent = "";
    byId("ime-score").textContent = "Đầu vào vượt giới hạn.";
    return;
  }
  typing.setAttribute("aria-invalid", "false");
  const mode = byId("ime-mode").value;
  const options = { mode, correct: byId("correct").checked };
  // Preserve legacy mixed/explicit key decoding; contextual lattice targets plain text.
  const choice=byId("ime-algorithm").value,enhanced=choice!=="legacy"&&mode==="plain",useVcor=enhanced&&choice==="vcor"&&vcor;
  if(enhanced&&choice==="vcor"&&!vcor){
    byId("cqn").textContent=byId("cvss").textContent="—";
    byId("ime-detail").textContent="Chưa có kết quả: cần nạp mô hình Vcorplus đã kiểm chứng.";
    byId("ime-score").textContent="Chưa có kết quả để đo.";
    byId("suggestions").replaceChildren();ambiguity.hidden=true;
    return;
  }
  const engine=enhanced?contextIME:ime;
  const out=useVcor?vcor.process(typing.value,options):engine.restore(typing.value,options);
  byId("cqn").textContent = out.text || "—";
  byId("cvss").textContent = out.cvss || "—";
  const edits = out.tokens.filter(t => t.source === "edit").length;
  const ambiguous = out.tokens.filter(t => t.candidates.length > 1).length;
  byId("ime-detail").textContent = (useVcor?"Vcorplus-20M · Trigram":enhanced?"Trigram mẫu (đối chứng)":"Bigram mẫu (đối chứng)") + " · " + out.tokens.length + " âm tiết/từ · " + edits + " đề xuất sửa ký tự · " + ambiguous + " vị trí nhiều ứng viên (không phải tỷ lệ sai).";
  showIMEScore();
  const explanations = out.tokens.filter(t => t.cvss?.candidates.length > 1);
  ambiguity.textContent = explanations.map(t => t.input + " → " + t.cvss.candidates.join(" / ")).join(" · ");
  ambiguity.hidden = !explanations.length;
  const suggestions = byId("suggestions");
  const buttons = (useVcor?vcor.predict(typing.value,{...options,limit:3}):engine.predictNext(typing.value,{...options,limit:3})).map(({ word }) => {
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

function loadVcor(){
 if(vcor)return Promise.resolve(vcor);
 if(loading)return loading;
 loading=loadVcorOnce().finally(()=>{loading=null;});return loading;
}
async function loadVcorOnce(){
 const status=byId("vcor-status"),button=byId("vcor-load");button.disabled=true;status.textContent="Đang tải mô hình tĩnh và kiểm tra SHA-256…";
 try{
  const base=new URL("../models/",import.meta.url),m=await fetch(new URL("vcorplus-manifest.json",base),{cache:"no-cache",redirect:"error"});if(!m.ok)throw Error("manifest unavailable");
  const manifest=await m.json();if(manifest.schema!=="kifa-model-manifest-v1"||!Number.isSafeInteger(manifest.bytes)||manifest.bytes<1||manifest.bytes>MAX_MODEL||manifest.sha256!==EXPECTED_VCOR_SHA)throw Error("manifest invalid");
  const response=await fetch(new URL("vcorplus.json",base),{redirect:"error"});if(!response.ok||!response.body)throw Error("model unavailable");
  const reader=response.body.getReader(),bytes=new Uint8Array(manifest.bytes);let offset=0;
  while(true){const {done,value}=await reader.read();if(done)break;if(offset+value.length>bytes.length){await reader.cancel();throw Error("model size mismatch");}bytes.set(value,offset);offset+=value.length;}
  if(offset!==bytes.length)throw Error("model size mismatch");
  vcor=new KiFa({model:await readVerifiedModel(bytes,manifest.sha256),smoothing:manifest.smoothing});
  status.textContent="ĐÃ NẠP · Vcorplus-20M 1.0.0 · SHA-256 hợp lệ · 10,15 MB · xử lý cục bộ.";
  showIME();return vcor;
 }catch{status.textContent="Lỗi nạp mô hình Vcorplus. Nhấn Thử nạp lại. Không tự động chuyển sang corpus mẫu.";showIME();}
 finally{button.disabled=false;}
}
function showIMEScore() {
  const reference = byId("ime-reference").value;
  const score = byId("ime-score");
  if(byId("cqn").textContent==="—"){score.textContent="Chưa có kết quả để đo.";return;}
  if (!reference.trim() || !typing.value.trim()) { score.textContent = "Chưa có văn bản đối chứng — chưa đo."; return; }
  try {
    const m = evaluateText(byId("cqn").textContent,reference);
    if (m.ser===null) {score.textContent="Văn bản chuẩn cần có âm tiết/từ.";return;}
    score.textContent = "SER: " + percent.format(m.ser) + " (" + m.errors + "/" + m.referenceCount + ") · SER không dấu: " + percent.format(m.spellingSer) + " (" + m.spellingErrors + "/" + m.referenceCount + "). " + (m.ser<.05 && m.spellingSer<.02 ? "Đạt mục tiêu trên mẫu đối chứng này." : "Chưa đạt mục tiêu trên mẫu đối chứng này.");
  } catch { score.textContent = "Văn bản vượt giới hạn đo."; }
}
const codecInput = byId("codec-input");
const codecMode = byId("codec-mode");
function showCodec() {
  const status = byId("codec-status");
  try {
    if (codecInput.value.length > codecInput.maxLength) throw new RangeError("length");
    const trits = parseTrits(codecInput.value);
    const limits = { maxTrits: 1200, maxFrameBytes: 2048 };
    const frame = encodeFrame(trits, { mode: codecMode.value, ...limits });
    const raw = encodeFrame(trits, { mode: "raw", ...limits });
    const info = inspectFrame(frame, limits);
    const restored = decodeFrame(frame, limits);
    const matches = restored.length === trits.length && restored.every((v, i) => v === trits[i]);
    byId("codec-size").textContent = info.frameBytes + " byte";
    byId("codec-raw").textContent = raw.length + " byte";
    byId("codec-header").textContent = info.headerBytes + " byte";
    status.textContent = (info.mode === "huffman" ? "Huffman khối" : "Đóng gói thô") + " · " +
      (matches ? "Khớp " + info.tritCount + "/" + trits.length + " trit sau giải nén." : "Chuỗi đọc lại khác đầu vào.");
    codecInput.setAttribute("aria-invalid", "false");
  } catch {
    for (const id of ["codec-size", "codec-raw", "codec-header"]) byId(id).textContent = "—";
    status.textContent = "Nhập tối đa 1.200 trit dạng -0++ hoặc -1,0,+1.";
    codecInput.setAttribute("aria-invalid", "true");
  }
}
function resetCodec() {
  codecInput.value = "-".repeat(240);
  codecMode.value = "auto";
  showCodec();
}

const tabs = [...document.querySelectorAll('[role="tab"]')];
function activate(tab) {
  for (const item of tabs) {
    const active = item === tab;
    item.setAttribute("aria-selected", String(active));
    item.tabIndex = active ? 0 : -1;
    byId(item.getAttribute("aria-controls")).hidden = !active;
  }
  if (tab === tabs[0]) drawChart();
  if(tab.id==="tab-ime"&&!vcor)loadVcor();
}
for (const tab of tabs) {
  tab.addEventListener("click", () => activate(tab));
  tab.addEventListener("keydown", event => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const offset = event.key === "ArrowLeft" ? -1 : 1;
    const target = event.key === "Home" ? tabs[0] : event.key === "End" ? tabs.at(-1) :
      tabs[(tabs.indexOf(tab) + offset + tabs.length) % tabs.length];
    activate(target);
    target.focus();
  });
}
for (const radio of document.querySelectorAll('input[name="pulse"]')) radio.addEventListener("change", showPulse);
codecInput.addEventListener("input", showCodec);
codecMode.addEventListener("change", showCodec);
byId("codec-reset").addEventListener("click", resetCodec);
signal.addEventListener("input", showSignal);
method.addEventListener("change", showSignal);
byId("signal-reset").addEventListener("click", () => {
  signal.value = signal.defaultValue;
  method.value = "astar";
  showSignal();
});
typing.addEventListener("input", showIME);
byId("vcor-load").addEventListener("click",loadVcor);
byId("ime-algorithm").addEventListener("change",()=>{if(byId("ime-algorithm").value==="vcor"&&!vcor)loadVcor();});
byId("ime-reference").addEventListener("input", showIMEScore);
for (const id of ["ime-mode", "correct", "ime-algorithm"]) byId(id).addEventListener("change", showIME);
byId("ime-reset").addEventListener("click", () => {
  typing.value = typing.defaultValue;
  byId("ime-mode").value = "plain";
  byId("correct").checked = true;
  byId("ime-algorithm").value = "vcor";
  if(!vcor)loadVcor();
  byId("ime-reference").value = "";
  showIME();
});
new ResizeObserver(drawChart).observe(canvas.parentElement);
showPulse();
resetCodec();
showSignal();
showIME();

// Direct navigation to the IME tab, including bookmarked links.
function routeHash(){if(location.hash==="#tab-ime")activate(byId("tab-ime"));}
window.addEventListener("hashchange",routeHash);routeHash();

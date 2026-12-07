export const FORMAT = "KTF1";
export const DEFAULT_LIMITS = Object.freeze({ maxTrits: 1_048_576, maxFrameBytes: 1_048_576 });
const MAGIC = [0x4b, 0x54, 0x46, 0x31]; // KTF1
const HEADER = 13;
const POWERS = [81, 27, 9, 3, 1];

export class KifaCodecError extends RangeError {
  constructor(code, message) {
    super(message);
    this.name = "KifaCodecError";
    this.code = code;
  }
}

function invalidFrame(message) { throw new KifaCodecError("INVALID_FRAME", message); }
function limitExceeded(message) { throw new KifaCodecError("LIMIT_EXCEEDED", message); }

function limitsFor(options) {
  if (!options || typeof options !== "object" || Array.isArray(options)) {
    throw new KifaCodecError("INVALID_OPTION", "expected an options object");
  }
  const { maxTrits = DEFAULT_LIMITS.maxTrits, maxFrameBytes = DEFAULT_LIMITS.maxFrameBytes } = options;
  for (const limit of [maxTrits, maxFrameBytes]) {
    if (!Number.isSafeInteger(limit) || limit < 0 || limit > 0xffffffff) {
      throw new KifaCodecError("INVALID_OPTION", "limits must be unsigned 32-bit integers");
    }
  }
  return { maxTrits, maxFrameBytes };
}

function shared(view) {
  return typeof SharedArrayBuffer !== "undefined" && view.buffer instanceof SharedArrayBuffer;
}

function frameInput(input, limits, snapshot = false) {
  if (!(input instanceof Uint8Array)) invalidFrame("expected Uint8Array frame bytes");
  if (input.length > limits.maxFrameBytes) limitExceeded("frame exceeds maxFrameBytes");
  return snapshot || shared(input) ? new Uint8Array(input) : input;
}

function blockAt(trits, i) {
  let value = 0;
  for (let j = i; j < i + 3; j++) value = 3 * value + (j < trits.length ? trits[j] + 1 : 0);
  return value;
}

function lengthsFor(frequencies) {
  const queue = [];
  const lengths = new Uint8Array(27);
  frequencies.forEach((weight, id) => {
    if (weight) queue.push({ id, weight });
  });
  if (!queue.length) return lengths;
  if (queue.length === 1) {
    lengths[queue[0].id] = 1;
    return lengths;
  }
  let id = 27;
  if (queue.length % 2 === 0) queue.push({ id: id++, weight: 0 });
  while (queue.length > 1) {
    queue.sort((a, b) => a.weight - b.weight || a.id - b.id);
    const children = queue.splice(0, 3);
    queue.push({ id: id++, weight: children.reduce((sum, x) => sum + x.weight, 0), children });
  }
  function visit(node, depth) {
    if (node.children) for (const child of node.children) visit(child, depth + 1);
    else if (node.id < 27) lengths[node.id] = depth;
  }
  visit(queue[0], 0);
  return lengths;
}

function canonicalCodes(lengths) {
  const symbols = Array.from({ length: 27 }, (_, id) => id).filter(id => lengths[id]);
  symbols.sort((a, b) => lengths[a] - lengths[b] || a - b);
  const codes = new Array(27);
  let next = 0;
  let previous = 0;
  for (const id of symbols) {
    const length = lengths[id];
    next *= 3 ** (length - previous);
    if (next >= 3 ** length) invalidFrame("oversubscribed ternary codebook");
    codes[id] = Array.from(next.toString(3).padStart(length, "0"), Number);
    next++;
    previous = length;
  }
  return codes;
}

function putDigit(bytes, start, index, digit) {
  bytes[start + Math.floor(index / 5)] += digit * POWERS[index % 5];
}

function getDigit(bytes, start, index) {
  return Math.floor(bytes[start + Math.floor(index / 5)] / POWERS[index % 5]) % 3;
}

export function encodeFrame(input, options = {}) {
  const limits = limitsFor(options);
  const { mode = "auto" } = options;
  if (!["auto", "raw", "huffman"].includes(mode)) throw new KifaCodecError("INVALID_OPTION", "invalid frame mode");
  if (!Array.isArray(input) && !(input instanceof Int8Array)) throw new KifaCodecError("INVALID_TRIT", "expected trit array or Int8Array");
  if (input.length > limits.maxTrits) limitExceeded("input exceeds maxTrits");
  const fromArray = Array.isArray(input);
  const trits = fromArray ? new Int8Array(input.length) : shared(input) ? new Int8Array(input) : input;
  for (let i = 0; i < trits.length; i++) {
    const trit = fromArray ? input[i] : trits[i];
    if (trit !== -1 && trit !== 0 && trit !== 1) throw new KifaCodecError("INVALID_TRIT", "expected trits -1, 0, +1");
    if (fromArray) trits[i] = trit;
  }
  let lengths;
  let symbolCount = 0;
  let codedDigits = 0;
  let useHuffman = false;
  if (mode !== "raw") {
    const frequencies = new Uint32Array(27);
    for (let i = 0; i < trits.length; i += 3) frequencies[blockAt(trits, i)]++;
    lengths = lengthsFor(frequencies);
    frequencies.forEach((n, id) => {
      if (n) symbolCount++;
      codedDigits += n * lengths[id];
    });
    const codedSize = 1 + 2 * symbolCount + Math.ceil(codedDigits / 5);
    useHuffman = mode === "huffman" || codedSize < Math.ceil(trits.length / 5);
  }
  const digitCount = useHuffman ? codedDigits : trits.length;
  if (digitCount > 0xffffffff) limitExceeded("digit count exceeds the KTF1 format");
  const start = HEADER + (useHuffman ? 1 + 2 * symbolCount : 0);
  const frameBytes = start + Math.ceil(digitCount / 5);
  if (frameBytes > limits.maxFrameBytes) limitExceeded("encoded frame exceeds maxFrameBytes");
  const frame = new Uint8Array(frameBytes);
  frame.set(MAGIC);
  frame[4] = Number(useHuffman);
  const view = new DataView(frame.buffer);
  view.setUint32(5, trits.length);
  view.setUint32(9, digitCount);
  if (useHuffman) {
    frame[HEADER] = symbolCount;
    let offset = HEADER + 1;
    for (let id = 0; id < 27; id++) {
      if (lengths[id]) {
        frame[offset++] = id;
        frame[offset++] = lengths[id];
      }
    }
    const codes = canonicalCodes(lengths);
    let pos = 0;
    for (let i = 0; i < trits.length; i += 3) {
      for (const digit of codes[blockAt(trits, i)]) putDigit(frame, start, pos++, digit);
    }
  } else {
    trits.forEach((trit, i) => putDigit(frame, start, i, trit + 1));
  }
  return frame;
}

function parseHeader(frame, limits) {
  if (frame.length < HEADER || MAGIC.some((byte, i) => frame[i] !== byte) || frame[4] > 1) invalidFrame("invalid KTF1 header");
  const view = new DataView(frame.buffer, frame.byteOffset, frame.byteLength);
  const count = view.getUint32(5);
  if (count > limits.maxTrits) limitExceeded("declared output exceeds maxTrits");
  const digits = view.getUint32(9);
  let start = HEADER;
  let lengths;
  if (frame[4] === 1) {
    const size = frame[HEADER];
    const blocks = Math.ceil(count / 3);
    if (size === undefined || size > 27 || size > blocks || (size === 0) !== (count === 0) ||
        digits < blocks || digits > 13 * blocks) invalidFrame("invalid Huffman counts");
    start += 1 + 2 * size;
    if (start > frame.length) invalidFrame("truncated codebook");
    lengths = new Uint8Array(27);
    let last = -1;
    for (let pos = HEADER + 1; pos < start; pos += 2) {
      const id = frame[pos];
      const length = frame[pos + 1];
      if (id <= last || id >= 27 || length < 1 || length > 13) invalidFrame("invalid codebook entry");
      lengths[id] = length;
      last = id;
    }
  } else if (digits !== count) {
    invalidFrame("invalid raw digit count");
  }
  if (frame.length !== start + Math.ceil(digits / 5)) invalidFrame("invalid payload length");
  for (let i = start; i < frame.length; i++) {
    if (frame[i] >= 243) invalidFrame("invalid packed trits");
  }
  if (digits % 5 && frame.at(-1) % (3 ** (5 - digits % 5))) invalidFrame("invalid byte padding");
  return { count, digits, start, lengths };
}

function readHuffman(frame, { count, digits, start, lengths }, output) {
  const root = Object.create(null);
  canonicalCodes(lengths).forEach((code, symbol) => {
    let node = root;
    for (const digit of code) node = node[digit] ??= Object.create(null);
    node.symbol = symbol;
  });
  let written = 0;
  let node = root;
  for (let i = 0; i < digits; i++) {
    node = node[getDigit(frame, start, i)];
    if (!node) invalidFrame("unknown Huffman prefix");
    if (node.symbol === undefined) continue;
    if (written >= count) invalidFrame("extra Huffman symbol");
    for (const divisor of [9, 3, 1]) {
      const digit = Math.floor(node.symbol / divisor) % 3;
      if (written < count) {
        if (output) output[written] = digit - 1;
        written++;
      } else if (digit !== 0) invalidFrame("invalid block padding");
    }
    node = root;
  }
  if (written !== count || node !== root) invalidFrame("incomplete Huffman payload");
}

export function inspectFrame(input, options = {}) {
  const limits = limitsFor(options);
  const frame = frameInput(input, limits);
  const header = parseHeader(frame, limits);
  if (header.lengths) readHuffman(frame, header);
  return { format: FORMAT, mode: header.lengths ? "huffman" : "raw", tritCount: header.count,
    payloadDigits: header.digits, headerBytes: header.start, frameBytes: frame.length };
}

export function decodeFrame(input, options = {}) {
  const limits = limitsFor(options);
  const frame = frameInput(input, limits);
  const header = parseHeader(frame, limits);
  const output = new Int8Array(header.count);
  if (header.lengths) readHuffman(frame, header, output);
  else for (let i = 0; i < output.length; i++) output[i] = getDigit(frame, header.start, i) - 1;
  return output;
}

async function sha256(bytes) {
  if (!globalThis.crypto?.subtle) throw new KifaCodecError("CRYPTO_UNAVAILABLE", "Web Crypto requires a secure context");
  const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, "0")).join("");
}

export async function frameSha256(input, options = {}) {
  return sha256(frameInput(input, limitsFor(options)));
}

export async function decodeVerifiedFrame(input, expectedSha256, options = {}) {
  if (typeof expectedSha256 !== "string" || !/^[a-fA-F0-9]{64}$/.test(expectedSha256)) {
    throw new KifaCodecError("INVALID_OPTION", "expected a 64-character hexadecimal SHA-256 digest");
  }
  const limits = limitsFor(options);
  const snapshot = frameInput(input, limits, true);
  if (await sha256(snapshot) !== expectedSha256.toLowerCase()) {
    throw new KifaCodecError("DIGEST_MISMATCH", "frame does not match the expected SHA-256");
  }
  return decodeFrame(snapshot, limits);
}

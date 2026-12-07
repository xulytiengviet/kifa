import { checkTrits } from "./model.js";

const MAGIC = [0x4b, 0x54, 0x46, 0x31]; // KTF1
const HEADER = 13;
const POWERS = [81, 27, 9, 3, 1];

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
    if (next >= 3 ** length) throw new RangeError("oversubscribed ternary codebook");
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

export function encodeFrame(trits, { mode = "auto" } = {}) {
  checkTrits(trits);
  if (!["auto", "raw", "huffman"].includes(mode)) throw new RangeError("invalid frame mode");
  if (trits.length > 0xffffffff) throw new RangeError("trit count exceeds the KTF1 format");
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
  if (digitCount > 0xffffffff) throw new RangeError("digit count exceeds the KTF1 format");
  const start = HEADER + (useHuffman ? 1 + 2 * symbolCount : 0);
  const frame = new Uint8Array(start + Math.ceil(digitCount / 5));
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

function parseHeader(frame) {
  if (!(frame instanceof Uint8Array) || frame.length < HEADER ||
      MAGIC.some((byte, i) => frame[i] !== byte) || frame[4] > 1) throw new RangeError("invalid KTF1 header");
  const view = new DataView(frame.buffer, frame.byteOffset, frame.byteLength);
  const count = view.getUint32(5);
  const digits = view.getUint32(9);
  let start = HEADER;
  let lengths;
  if (frame[4] === 1) {
    const size = frame[HEADER];
    const blocks = Math.ceil(count / 3);
    if (size === undefined || size > 27 || size > blocks || (size === 0) !== (count === 0) ||
        digits < blocks || digits > 13 * blocks) throw new RangeError("invalid Huffman counts");
    start += 1 + 2 * size;
    if (start > frame.length) throw new RangeError("truncated codebook");
    lengths = new Uint8Array(27);
    let last = -1;
    for (let pos = HEADER + 1; pos < start; pos += 2) {
      const id = frame[pos];
      const length = frame[pos + 1];
      if (id <= last || id >= 27 || length < 1 || length > 13) throw new RangeError("invalid codebook entry");
      lengths[id] = length;
      last = id;
    }
  } else if (digits !== count) {
    throw new RangeError("invalid raw digit count");
  }
  if (frame.length !== start + Math.ceil(digits / 5)) throw new RangeError("invalid payload length");
  for (let i = start; i < frame.length; i++) {
    if (frame[i] >= 243) throw new RangeError("invalid packed trits");
  }
  if (digits % 5 && frame.at(-1) % (3 ** (5 - digits % 5))) throw new RangeError("invalid byte padding");
  return { count, digits, start, lengths };
}

export function decodeFrame(frame) {
  const { count, digits, start, lengths } = parseHeader(frame);
  if (!lengths) return Array.from({ length: count }, (_, i) => getDigit(frame, start, i) - 1);
  const root = {};
  canonicalCodes(lengths).forEach((code, symbol) => {
    let node = root;
    for (const digit of code) node = node[digit] ??= {};
    node.symbol = symbol;
  });
  const output = [];
  let node = root;
  for (let i = 0; i < digits; i++) {
    node = node[getDigit(frame, start, i)];
    if (!node) throw new RangeError("unknown Huffman prefix");
    if (node.symbol === undefined) continue;
    if (output.length >= count) throw new RangeError("extra Huffman symbol");
    for (const divisor of [9, 3, 1]) {
      const digit = Math.floor(node.symbol / divisor) % 3;
      if (output.length < count) output.push(digit - 1);
      else if (digit !== 0) throw new RangeError("invalid block padding");
    }
    node = root;
  }
  if (output.length !== count || node !== root) throw new RangeError("incomplete Huffman payload");
  return output;
}

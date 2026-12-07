import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { decodeFrame as legacyDecode, encodeFrame as legacyEncode } from "../src/index.js";
import { DEFAULT_LIMITS, FORMAT, KifaCodecError, decodeFrame, decodeVerifiedFrame, encodeFrame,
  frameSha256, inspectFrame } from "kifa-tdvnh/codec";

const codeIs = code => e => e instanceof KifaCodecError && e.code === code;
const raw = Uint8Array.from([75, 84, 70, 49, 0, 0, 0, 0, 5, 0, 0, 0, 5, 53]);
const huffman = Uint8Array.from([75, 84, 70, 49, 1, 0, 0, 0, 5, 0, 0, 0, 2, 2, 5, 1, 24, 1, 27]);
const expected = Int8Array.from([-1, 0, 1, 1, 1]);
const limits = { maxTrits: 5, maxFrameBytes: 19 };

test("KTF1 v0.1 vectors retain byte order, typed SDK and legacy array return", () => {
  assert.equal(FORMAT, "KTF1");
  for (const [mode, bytes] of [["raw", raw], ["huffman", huffman]]) {
    assert.deepEqual(encodeFrame(expected, { mode, ...limits }), bytes);
    assert.deepEqual(decodeFrame(legacyEncode(expected, { mode }), limits), expected);
    assert.deepEqual(legacyDecode(bytes), [...expected]);
    const view = Uint8Array.from([88, ...bytes, 77]).subarray(1, -1);
    const info = inspectFrame(view, limits);
    assert.deepEqual(info, { format: FORMAT, mode, tritCount: 5, frameBytes: bytes.length,
      headerBytes: mode === "raw" ? 13 : 18, payloadDigits: mode === "raw" ? 5 : 2 });
  }
});

test("SDK enforces explicit input, declared output and frame budgets at boundaries", () => {
  assert.ok(Object.isFrozen(DEFAULT_LIMITS));
  for (const f of [decodeFrame, inspectFrame]) {
    assert.throws(() => f(raw, { maxTrits: 4 }), codeIs("LIMIT_EXCEEDED"));
    assert.throws(() => f(raw, { maxFrameBytes: raw.length - 1 }), codeIs("LIMIT_EXCEEDED"));
    assert.doesNotThrow(() => f(raw, { maxTrits: 5, maxFrameBytes: raw.length }));
    const declared = raw.slice();
    new DataView(declared.buffer).setUint32(5, DEFAULT_LIMITS.maxTrits + 1);
    assert.throws(() => f(declared), codeIs("LIMIT_EXCEEDED"));
  }
  assert.throws(() => encodeFrame(expected, { maxTrits: 4 }), codeIs("LIMIT_EXCEEDED"));
  assert.throws(() => encodeFrame(expected, { maxFrameBytes: 13 }), codeIs("LIMIT_EXCEEDED"));
  const full = new Int8Array(DEFAULT_LIMITS.maxTrits);
  assert.deepEqual(decodeFrame(encodeFrame(full)), full);
  assert.throws(() => encodeFrame(new Int8Array(full.length + 1)), codeIs("LIMIT_EXCEEDED"));
});

test("structured errors cover invalid data and options; budgets do not leak between calls", () => {
  for (const options of [null, false, [], { maxTrits: -1 }, { maxTrits: Infinity }, { maxFrameBytes: 2 ** 32 }]) {
    assert.throws(() => decodeFrame(raw, options), codeIs("INVALID_OPTION"));
  }
  for (const trits of [[0, 2], [NaN], new Array(3), "0", [256]]) {
    assert.throws(() => encodeFrame(trits), codeIs("INVALID_TRIT"));
  }
  assert.throws(() => encodeFrame([], { mode: "other" }), codeIs("INVALID_OPTION"));
  assert.throws(() => decodeFrame([...raw]), codeIs("INVALID_FRAME"));
  const empty = encodeFrame([], { maxTrits: 0 });
  assert.equal(inspectFrame(empty, { maxTrits: 0 }).tritCount, 0);
  assert.deepEqual(decodeFrame(raw), expected);
});

test("inspect validates the full payload and both kinds of padding", () => {
  const badPrefix = huffman.slice(); badPrefix[18] = 54;
  const badBlock = huffman.slice(); badBlock[16] = 25;
  const badTail = encodeFrame([0]); badTail[13]++;
  for (const frame of [raw.slice(0, -1), badPrefix, badBlock, badTail, Uint8Array.of(75, 84)]) {
    assert.throws(() => inspectFrame(frame), codeIs("INVALID_FRAME"));
    assert.throws(() => decodeFrame(frame), codeIs("INVALID_FRAME"));
  }
});

test("SHA-256 uses the visible byte range and pins the frame across the async boundary", async () => {
  const hex = createHash("sha256").update(raw).digest("hex");
  const view = Buffer.from([11, ...raw, 22]).subarray(1, -1);
  assert.equal(await frameSha256(view), hex);
  const pending = decodeVerifiedFrame(view, hex.toUpperCase());
  view[13] = 0;
  assert.deepEqual(await pending, expected);
  assert.doesNotThrow(() => inspectFrame(view));
  await assert.rejects(decodeVerifiedFrame(view, hex), codeIs("DIGEST_MISMATCH"));
  await assert.rejects(decodeVerifiedFrame(raw, "invalid"), codeIs("INVALID_OPTION"));
  await assert.rejects(frameSha256(raw, { maxFrameBytes: 5 }), codeIs("LIMIT_EXCEEDED"));
});

test("shared byte views and single-read array inputs preserve every trit", async () => {
  const frame = new Uint8Array(new SharedArrayBuffer(raw.length));
  frame.set(raw);
  assert.deepEqual(decodeFrame(frame), expected);
  const input = [-1, 0, 1, 1, 1];
  let reads = 0;
  Object.defineProperty(input, 0, { get() { reads++; return -1; } });
  assert.deepEqual(encodeFrame(input), raw);
  assert.equal(reads, 1);
  assert.deepEqual(await decodeVerifiedFrame(frame, await frameSha256(raw)), expected);
});

test("documentation example counts full header and round-trips the repeated block", () => {
  const data = new Int8Array(240).fill(-1);
  const frame = encodeFrame(data);
  assert.equal(inspectFrame(frame).frameBytes, 32);
  assert.equal(inspectFrame(frame).headerBytes, 16);
  assert.equal(encodeFrame(data, { mode: "raw" }).length, 61);
  assert.deepEqual(decodeFrame(frame), data);
});

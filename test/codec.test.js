import test from "node:test";
import assert from "node:assert/strict";
import { BASE27, base27ToTrits, tritsToBase27, encodeFrame, decodeFrame, parseTrits, formatTrits } from "../src/index.js";

test("CLI and browser trit syntax round-trips compact, signed and Unicode input", () => {
  for (const input of ["-0++", "−0++", "−1,0,+1,1", "-1 0 +1 1"]) {
    assert.equal(formatTrits(parseTrits(input)), "-0++");
  }
  assert.equal(formatTrits(parseTrits("")), "");
  for (const input of ["-2", "-1,,0", "+1,", "x"]) assert.throws(() => parseTrits(input), RangeError);
});

test("all 27 symbols and B27 digit order", () => {
  assert.deepEqual(base27ToTrits("an "), [-1, -1, -1, 0, 0, 0, 1, 1, 1]);
  assert.equal(tritsToBase27(base27ToTrits(BASE27)), BASE27);
  for (const invalid of ["Tôi", "A", ".", "\n"]) assert.throws(() => base27ToTrits(invalid), RangeError);
  assert.throws(() => tritsToBase27([0, 1]), RangeError);
  assert.throws(() => tritsToBase27([0, 0, 2]), RangeError);
});

test("raw and block Huffman golden byte vectors", () => {
  const data = [-1, 0, 1, 1, 1];
  const frames = [
    ["raw", [75, 84, 70, 49, 0, 0, 0, 0, 5, 0, 0, 0, 5, 53]],
    ["huffman", [75, 84, 70, 49, 1, 0, 0, 0, 5, 0, 0, 0, 2, 2, 5, 1, 24, 1, 27]]
  ];
  for (const [mode, bytes] of frames) {
    assert.deepEqual([...encodeFrame(data, { mode })], bytes);
    const wrapped = Uint8Array.from([255, ...bytes, 255]);
    assert.deepEqual(decodeFrame(wrapped.subarray(1, -1)), data);
  }
});

test("round-trip all tails, single-symbol, even/odd alphabets and deterministic noise", () => {
  let seed = 42;
  const pool = Array.from({ length: 450 }, () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed % 3 - 1;
  });
  for (let n = 0; n < pool.length; n++) {
    for (const mode of ["raw", "huffman", "auto"]) {
      const trits = pool.slice(0, n);
      assert.deepEqual(decodeFrame(encodeFrame(Int8Array.from(trits), { mode })), trits);
    }
  }
  for (let size = 1; size <= 27; size++) {
    const trits = base27ToTrits(BASE27.slice(0, size).repeat(5));
    assert.deepEqual(decodeFrame(encodeFrame(trits, { mode: "huffman" })), trits);
  }
});

test("auto compares byte counts including codebook and packing", () => {
  for (const trits of [[], [0], [1, 0, -1], Array(4000).fill(0), base27ToTrits(BASE27.repeat(25))]) {
    const options = ["raw", "huffman"].map(mode => encodeFrame(trits, { mode }));
    assert.deepEqual(encodeFrame(trits), options[options[1].length < options[0].length ? 1 : 0]);
  }
  assert.equal(encodeFrame(Array(4000).fill(0))[4], 1);
  assert.equal(encodeFrame(base27ToTrits(BASE27.repeat(25)))[4], 0);
});

test("reject malformed framing, padding, invalid codes and truncation", () => {
  const raw = encodeFrame([0]);
  function corrupt(frame, offset, byte) {
    const changed = frame.slice();
    changed[offset] = byte;
    assert.throws(() => decodeFrame(changed), RangeError);
  }
  corrupt(raw, 0, 0);
  corrupt(raw, 4, 2);
  corrupt(raw, 12, 2);
  corrupt(raw, 13, 243);
  corrupt(raw, 13, 82);
  assert.throws(() => decodeFrame(raw.slice(0, -1)), RangeError);
  assert.throws(() => decodeFrame(Uint8Array.from([...raw, 0])), RangeError);
  const h = encodeFrame([-1, 0, 1, 1, 1], { mode: "huffman" });
  corrupt(h, 13, 28);
  corrupt(h, 16, 5);  // duplicate id
  corrupt(h, 15, 14); // invalid length
  corrupt(h, 17, 2);  // incomplete code at the end
  corrupt(h, 18, 54); // unused prefix
  corrupt(h, 16, 25); // nonzero padding in final source block
  const crowded = encodeFrame(base27ToTrits("abcdefgh"), { mode: "huffman" });
  for (let i = 0; i < crowded[13]; i++) crowded[15 + 2 * i] = 1;
  assert.throws(() => decodeFrame(crowded), /oversubscribed/);
});

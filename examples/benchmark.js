import { performance } from "node:perf_hooks";
import { DEFAULT_MODEL, decode, decodeFrame, encodeFrame, trainNGram } from "../src/index.js";
import assert from "node:assert/strict";

function generator(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 0x100000000;
  };
}

function sample(row, random) {
  const draw = random();
  return draw < row[0] ? 0 : draw < row[0] + row[1] ? 1 : 2;
}

function simulate(random, count, length) {
  return Array.from({ length: count }, () => {
    let state = sample(DEFAULT_MODEL.initial, random);
    const clean = [];
    const noisy = [];
    for (let t = 0; t < length; t++) {
      if (t) state = sample(DEFAULT_MODEL.transition[state], random);
      clean.push(state - 1);
      noisy.push(sample(DEFAULT_MODEL.emission[state], random) - 1);
    }
    return { clean, noisy };
  });
}

const training = simulate(generator(20261206), 24, 96);
const testing = simulate(generator(20261207), 32, 96);
const model = { ...DEFAULT_MODEL, weight: 0.35, ngram: trainNGram(training.map(x => x.clean)) };
const baseline = [];
const results = [];
const recovered = [];
const errors = (a, b) => a.reduce((sum, value, i) => sum + Number(value !== b[i]), 0);
const total = testing.reduce((sum, x) => sum + x.clean.length, 0);
for (const method of ["viterbi", "dijkstra", "astar"]) {
  const start = performance.now();
  let expanded = 0;
  let incorrect = 0;
  for (const [i, { noisy, clean }] of testing.entries()) {
    const out = decode(noisy, model, { method });
    if (method === "viterbi") {
      baseline.push(out.cost);
      recovered.push(...out.path);
    } else assert.ok(Math.abs(out.cost - baseline[i]) < 1e-9);
    expanded += out.expanded;
    incorrect += errors(out.path, clean);
  }
  results.push({ method, errors: incorrect, total, expanded, milliseconds: +(performance.now() - start).toFixed(2) });
}
const frame = encodeFrame(recovered);
assert.deepEqual(decodeFrame(frame), recovered);
console.log(JSON.stringify({
  trainSeed: 20261206, testSeed: 20261207, trainSequences: training.length, testSequences: testing.length,
  observedErrors: testing.reduce((sum, x) => sum + errors(x.clean, x.noisy), 0),
  hmmOnlyErrors: testing.reduce((sum, x) => sum + errors(x.clean, decode(x.noisy, DEFAULT_MODEL).path), 0),
  results, frameMode: frame[4] ? "huffman" : "raw", frameBytes: frame.length,
  rawFrameBytes: encodeFrame(recovered, { mode: "raw" }).length
}, null, 2));

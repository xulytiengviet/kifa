import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_MODEL, NoPathError, baumWelch, decode, forwardBackward, trainNGram } from "../src/index.js";

const alphabet = [-1, 0, 1];
const methods = ["viterbi", "dijkstra", "astar"];
const almost = (x, y, eps = 1e-10) => assert.ok(Math.abs(x - y) < eps, x + " vs " + y);
const sequences = n => n === 0 ? [[]] : sequences(n - 1).flatMap(a => alphabet.map(s => [...a, s]));
const example = {
  initial: [0.5, 0.3, 0.2],
  transition: [[0.7, 0.15, 0.15], [0.1, 0.8, 0.1], [0.23, 0.19, 0.58]],
  emission: [[0.65, 0.25, 0.1], [0.13, 0.73, 0.14], [0.25, 0.02, 0.73]],
  ngram: { order: 3, rows: { "": [0.4, 0.35, 0.25], "1": [0.6, 0.1, 0.3], "01": [0.02, 0.95, 0.03] } },
  weight: 0.63
};

// Independent oracle over complete hidden paths, with no trellis or shared scorer.
function prior(model, history, digit) {
  if (!history.length) return model.initial[digit];
  const base = model.transition[history.at(-1) + 1][digit];
  if (!model.weight) return base;
  const gram = model.ngram;
  for (let n = Math.min(history.length, gram.order - 1); n >= 0; n--) {
    const key = history.slice(history.length - n).map(t => t + 1).join("");
    if (Object.hasOwn(gram.rows, key)) return (1 - model.weight) * base + model.weight * gram.rows[key][digit];
  }
}

function joint(path, obs, model) {
  return path.reduce((p, state, t) =>
    p * prior(model, path.slice(0, t), state + 1) * model.emission[state + 1][obs[t] + 1], 1);
}

function enumerate(obs, model) {
  const paths = sequences(obs.length).map(path => ({ path, p: joint(path, obs, model) }));
  const evidence = paths.reduce((s, x) => s + x.p, 0);
  const optimum = Math.max(...paths.map(x => x.p));
  return { paths, evidence, optimum };
}

test("all 81 length-four observations: MAP, evidence and each posterior agree with enumeration", () => {
  for (const obs of sequences(4)) {
    const { paths, evidence, optimum } = enumerate(obs, example);
    for (const method of methods) {
      const found = decode(obs, example, { method });
      almost(found.cost, -Math.log(optimum));
      almost(joint(found.path, obs, example), optimum);
    }
    const { posterior, logLikelihood } = forwardBackward(obs, example);
    almost(logLikelihood, Math.log(evidence));
    posterior.forEach((row, t) => alphabet.forEach((s, i) => {
      const mass = paths.filter(p => p.path[t] === s).reduce((sum, x) => sum + x.p, 0);
      almost(row[i], mass / evidence);
    }));
  }
});

test("unigram-only interpolation, first-order HMM and equal-cost paths", () => {
  const uniform = [1 / 3, 1 / 3, 1 / 3];
  for (const model of [
    { ...example, weight: 1, ngram: { order: 1, rows: { "": [0.7, 0.2, 0.1] } } },
    { ...example, weight: 0 },
    { initial: uniform, transition: Array(3).fill(uniform), emission: Array(3).fill(uniform) }
  ]) {
    for (const obs of sequences(2)) {
      const { optimum, evidence } = enumerate(obs, model);
      for (const method of methods) almost(decode(obs, model, { method }).cost, -Math.log(optimum));
      almost(forwardBackward(obs, model).logLikelihood, Math.log(evidence));
    }
  }
});

test("empty input, zero-probability edges, impossible observations and invalid parameters", () => {
  const identity = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  const sparse = { initial: [1, 0, 0], transition: identity, emission: identity };
  for (const method of methods) {
    assert.deepEqual(decode([], sparse, { method }), { path: [], cost: 0, expanded: 0 });
    assert.deepEqual(decode([-1, -1], sparse, { method }).path, [-1, -1]);
    assert.throws(() => decode([-1, 1], sparse, { method }), NoPathError);
  }
  assert.deepEqual(forwardBackward([], sparse), { logLikelihood: 0, posterior: [] });
  assert.throws(() => forwardBackward([-1, 0], sparse), NoPathError);
  assert.throws(() => baumWelch([[0]], sparse), NoPathError);
  assert.throws(() => decode([3]), RangeError);
  assert.throws(() => decode([0], { ...sparse, initial: [0.4, 0.4, 0.4] }), RangeError);
  assert.throws(() => decode([], { ...sparse, weight: 0.4 }), RangeError);
  assert.throws(() => decode([], sparse, { method: "beam" }), RangeError);
});

test("log-space scores remain finite for subnormal joint probabilities and long inputs", () => {
  const rare = { ...example, weight: 0, initial: [1e-280, 1, 0],
    emission: [[1e-280, 1, 0], [0, 1, 0], [0, 1, 0]] };
  almost(forwardBackward([-1], rare).logLikelihood, 2 * Math.log(1e-280));
  for (const method of methods) almost(decode([-1], rare, { method }).cost, -2 * Math.log(1e-280));
  const long = Array.from({ length: 3000 }, (_, i) => i % 3 - 1);
  const stats = forwardBackward(long, DEFAULT_MODEL);
  assert.ok(Number.isFinite(stats.logLikelihood));
  almost(stats.posterior.at(-1).reduce((a, b) => a + b), 1);
});

test("additive smoothing, history length and sentence boundaries", () => {
  const gram = trainNGram([[-1, 0, 1], [-1, 0]], { order: 3, alpha: 1 });
  assert.deepEqual(gram.rows["0"], [1 / 5, 3 / 5, 1 / 5]);
  assert.deepEqual(gram.rows["01"], [1 / 4, 1 / 4, 2 / 4]);
  assert.equal(gram.rows["2"], undefined);
  assert.deepEqual(trainNGram([], { order: 1 }).rows[""], [1 / 3, 1 / 3, 1 / 3]);
  assert.throws(() => trainNGram([[2]]), RangeError);
});

test("one Baum–Welch step matches exhaustive mixture responsibilities, then evidence increases", () => {
  const data = [[-1, 0, 1, 0], [0, 0, 1, -1], [], [1]];
  const row = () => [0, 0, 0];
  const pi = row(), a = [row(), row(), row()], b = [row(), row(), row()];
  for (const obs of data) {
    const { paths, evidence } = enumerate(obs, example);
    for (const { path, p } of paths) {
      path.forEach((s, t) => {
        const d = s + 1;
        const mass = p / evidence;
        b[d][obs[t] + 1] += mass;
        if (t === 0) pi[d] += mass;
        else {
          const prev = path[t - 1] + 1;
          a[prev][d] += mass * (1 - example.weight) * example.transition[prev][d] / prior(example, path.slice(0, t), d);
        }
      });
    }
  }
  const check = (row, expected) => row.forEach((v, i) => almost(v, expected[i] / expected.reduce((s, x) => s + x)));
  const original = JSON.stringify(example);
  const one = baumWelch(data, example, { iterations: 1 }).model;
  check(one.initial, pi);
  one.transition.forEach((r, i) => check(r, a[i]));
  one.emission.forEach((r, i) => check(r, b[i]));
  const fit = baumWelch(data, example);
  assert.equal(JSON.stringify(example), original);
  assert.deepEqual(fit.model.ngram, example.ngram);
  for (let i = 1; i < fit.logLikelihoods.length; i++) assert.ok(fit.logLikelihoods[i] >= fit.logLikelihoods[i - 1] - 1e-10);
  const fixed = baumWelch(data, { ...example, weight: 1 }, { iterations: 2 }).model;
  assert.deepEqual(fixed.transition, example.transition);
  assert.throws(() => baumWelch([[]]), RangeError);
});

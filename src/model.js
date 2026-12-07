export const DEFAULT_MODEL = Object.freeze({
  initial: Object.freeze([1 / 3, 1 / 3, 1 / 3]),
  transition: symmetric(0.85),
  emission: symmetric(0.78)
});

function symmetric(diagonal) {
  const other = (1 - diagonal) / 2;
  return Object.freeze(Array.from({ length: 3 }, (_, i) =>
    Object.freeze(Array.from({ length: 3 }, (_, j) => i === j ? diagonal : other))));
}

export function checkTrits(sequence) {
  if (!Array.isArray(sequence) && !(sequence instanceof Int8Array)) {
    throw new TypeError("expected a trit array or Int8Array");
  }
  if (sequence.length > 1_048_576) throw new RangeError("trit array limit");
  for (const trit of sequence) {
    if (trit !== -1 && trit !== 0 && trit !== 1) throw new RangeError("expected trits -1, 0, +1");
  }
  return sequence;
}

function checkOrder(order) {
  if (!Number.isSafeInteger(order) || order < 1 || order > 5) throw new RangeError("order must be in [1,5]");
}

export function logAdd(a, b) {
  if (a === -Infinity) return b;
  if (b === -Infinity) return a;
  const high = Math.max(a, b);
  return high + Math.log1p(Math.exp(Math.min(a, b) - high));
}

function distribution(row, field) {
  if (!Array.isArray(row) || row.length !== 3 ||
      Array.from(row).some(p => !Number.isFinite(p) || p < 0 || p > 1) ||
      Math.abs(row[0] + row[1] + row[2] - 1) > 1e-10) {
    throw new RangeError(field + " must contain three probabilities summing to one");
  }
  return row;
}

function matrix(rows, field) {
  if (!Array.isArray(rows) || rows.length !== 3) throw new RangeError(field + " must have three rows");
  return Array.from(rows, row => distribution(row, field));
}

export function trainNGram(sequences, { order = 3, alpha = 0.5 } = {}) {
  checkOrder(order);
  if (!Number.isFinite(alpha) || alpha <= 0) throw new RangeError("alpha must be positive");
  const counts = new Map([["", [0, 0, 0]]]);
  let total=0, count=0;
  for (const sequence of sequences) {
    if(++count>4096 || (total+=sequence.length)>2_000_000) throw new RangeError("training budget");
    let history = "";
    for (const trit of checkTrits(sequence)) {
      const digit = trit + 1;
      for (let pos = 0; pos <= history.length; pos++) {
        const key = history.slice(pos);
        if (!counts.has(key)) counts.set(key, [0, 0, 0]);
        counts.get(key)[digit]++;
      }
      if (order > 1) history = (history + digit).slice(1 - order);
    }
  }
  const rows = {};
  const scale = Math.max(alpha, 1);
  for (const [key, row] of counts) {
    const total = (row[0] + row[1] + row[2]) / scale + 3 * (alpha / scale);
    rows[key] = row.map(count => (count / scale + alpha / scale) / total);
  }
  return { order, rows };
}

// Prior probabilities are normalized before search. Mixing the HMM and the
// fixed n-gram also gives an explicit component responsibility for the EM step.
export function compileModel(model = DEFAULT_MODEL) {
  const initial = distribution(model.initial, "initial");
  const transition = matrix(model.transition, "transition");
  const emission = matrix(model.emission, "emission");
  const { ngram, weight = 0 } = model;
  if (!Number.isFinite(weight) || weight < 0 || weight > 1) throw new RangeError("weight must be in [0, 1]");
  if (weight > 0 && !ngram) throw new RangeError("a nonzero weight requires an ngram");
  if (ngram) {
    checkOrder(ngram.order);
    if (!ngram.rows || !Object.hasOwn(ngram.rows, "")) throw new RangeError("ngram needs a unigram row");
    if(Object.keys(ngram.rows).length>121)throw new RangeError("ngram row budget");
    for (const [key, row] of Object.entries(ngram.rows)) {
      if (!/^[012]*$/.test(key) || key.length >= ngram.order) throw new RangeError("invalid ngram context");
      distribution(row, "ngram row");
    }
  }
  const memory = weight ? Math.max(1, ngram.order - 1) : 1;
  const emissionCost = emission.map(row => row.map(p => -Math.log(p)));
  const observationBound = [0, 1, 2].map(d => Math.min(...emissionCost.map(row => row[d])));
  const cache = new Map();

  function edgesFor(history) {
    const first = history === "";
    const base = first ? initial : transition[Number(history.at(-1))];
    let contextual;
    if (!first && weight) {
      let key = ngram.order === 1 ? "" : history;
      while (!Object.hasOwn(ngram.rows, key)) key = key.slice(1);
      contextual = ngram.rows[key];
    }
    const byObservation = [[], [], []];
    for (let digit = 0; digit < 3; digit++) {
      const hmm = Math.log(base[digit]) + (contextual ? Math.log1p(-weight) : 0);
      const gram = contextual ? Math.log(weight) + Math.log(contextual[digit]) : -Infinity;
      const prior = logAdd(hmm, gram);
      if (prior === -Infinity) continue;
      const hmmShare = Math.exp(hmm - prior);
      const state = (history + digit).slice(-memory);
      for (let obs = 0; obs < 3; obs++) {
        if (emission[digit][obs] === 0) continue;
        byObservation[obs].push({ state, label: digit - 1, digit,
          cost: -Math.min(0, prior) + emissionCost[digit][obs], hmmShare });
      }
    }
    return byObservation;
  }

  return observations => {
    checkTrits(observations);
    if(observations.length>16384||observations.length*3**memory>1048576)throw new RangeError("inference budget");
    return {
      start: "", length: observations.length,
      edges(time, history) {
        if (!cache.has(history)) cache.set(history, edgesFor(history));
        return cache.get(history)[observations[time] + 1];
      },
      suffixLowerBounds() {
        const suffix = new Float64Array(observations.length + 1);
        for (let t = observations.length - 1; t >= 0; t--) {
          suffix[t] = suffix[t + 1] + observationBound[observations[t] + 1];
        }
        return suffix;
      }
    };
  };
}

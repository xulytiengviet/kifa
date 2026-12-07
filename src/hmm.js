import { compileModel, DEFAULT_MODEL, logAdd } from "./model.js";
import { NoPathError, search } from "./search.js";

export function decode(observations, model = DEFAULT_MODEL, { method = "viterbi" } = {}) {
  const graph = compileModel(model)(observations);
  return search(graph, method);
}

function infer(graph, observations, counts, returnPosterior) {
  const layers = [new Map([[graph.start, 0]])];
  const scales = [];
  let logLikelihood = 0;
  for (let t = 0; t < graph.length; t++) {
    const next = new Map();
    for (const [state, prefix] of layers[t]) {
      for (const edge of graph.edges(t, state)) {
        next.set(edge.state, logAdd(next.get(edge.state) ?? -Infinity, prefix - edge.cost));
      }
    }
    if (!next.size) throw new NoPathError();
    let scale = -Infinity;
    for (const score of next.values()) scale = logAdd(scale, score);
    for (const [key, score] of next) next.set(key, score - scale);
    scales.push(scale);
    logLikelihood += scale;
    layers.push(next);
  }

  const posterior = returnPosterior ? new Array(graph.length) : undefined;
  let tails = new Map(Array.from(layers.at(-1).keys(), state => [state, 0]));
  for (let t = graph.length - 1; t >= 0; t--) {
    const previous = new Map();
    const marginal = [0, 0, 0];
    for (const [state, prefix] of layers[t]) {
      let total = -Infinity;
      for (const edge of graph.edges(t, state)) {
        if (!tails.has(edge.state)) continue;
        const suffix = tails.get(edge.state) - edge.cost - scales[t];
        total = logAdd(total, suffix);
        const mass = Math.exp(prefix + suffix);
        marginal[edge.digit] += mass;
        if (counts) {
          if (t === 0) counts.initial[edge.digit] += mass;
          else counts.transition[Number(state.at(-1))][edge.digit] += mass * edge.hmmShare;
          counts.emission[edge.digit][observations[t] + 1] += mass;
        }
      }
      if (total !== -Infinity) previous.set(state, total);
    }
    if (returnPosterior) {
      const sum = marginal[0] + marginal[1] + marginal[2];
      posterior[t] = marginal.map(p => p / sum);
    }
    tails = previous;
  }
  return { logLikelihood, posterior };
}

export function forwardBackward(observations, model = DEFAULT_MODEL) {
  return infer(compileModel(model)(observations), observations, null, true);
}

function expectation(sequences, model) {
  const row = () => [0, 0, 0];
  const counts = { initial: row(), transition: [row(), row(), row()], emission: [row(), row(), row()] };
  const lattice = compileModel(model);
  let logLikelihood = 0;
  for (const observations of sequences) {
    logLikelihood += infer(lattice(observations), observations, counts, false).logLikelihood;
  }
  return { counts, logLikelihood };
}

function maximize(counts, old) {
  const total = counts[0] + counts[1] + counts[2];
  return total ? counts.map(n => n / total) : [...old];
}

export function baumWelch(sequences, initialModel = DEFAULT_MODEL, { iterations = 15, tolerance = 1e-7 } = {}) {
  if (!Number.isSafeInteger(iterations) || iterations < 0 || iterations > 100) throw new RangeError("invalid iterations");
  if (!Number.isFinite(tolerance) || tolerance < 0) throw new RangeError("invalid tolerance");
  const data=[];let total=0;
  for(const seq of sequences){if(data.length>=4096||(total+=seq.length)>250000)throw new RangeError("EM training budget");data.push(seq);}
  const memory=initialModel.weight?Math.max(1,(initialModel.ngram?.order??1)-1):1;
  if(total*3**memory*(iterations+1)>50_000_000)throw new RangeError("EM work budget");
  if (!data.some(sequence => sequence.length > 0)) throw new RangeError("need at least one observation");
  let model = structuredClone(initialModel);
  let step = expectation(data, model);
  const logLikelihoods = [step.logLikelihood];
  for (let i = 0; i < iterations; i++) {
    const { counts } = step;
    model = {
      ...model,
      initial: maximize(counts.initial, model.initial),
      transition: counts.transition.map((row, j) => maximize(row, model.transition[j])),
      emission: counts.emission.map((row, j) => maximize(row, model.emission[j]))
    };
    step = expectation(data, model);
    const improvement = step.logLikelihood - logLikelihoods.at(-1);
    logLikelihoods.push(step.logLikelihood);
    if (improvement <= tolerance) break;
  }
  return { model, logLikelihoods, iterations: logLikelihoods.length - 1 };
}

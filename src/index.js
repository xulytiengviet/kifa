import { decode } from "./hmm.js";
import { checkTrits, DEFAULT_MODEL } from "./model.js";
import { encodeFrame } from "./codec.js";
import { createIME } from "./ime.js";

export { decode, forwardBackward, baumWelch } from "./hmm.js";
export { DEFAULT_MODEL, trainNGram } from "./model.js";
export { encodeFrame, decodeFrame } from "./codec.js";
export { createIME, createContextIME } from "./ime.js";
export { evaluateText } from "./ime-evaluation.js";
export { KiFa, createVcorIME, validateModel, readVerifiedModel } from "./language.js";
export { NoPathError } from "./search.js";
export { demoCorpus } from "./corpus.js";
export { default as converter } from "./converter.js";
export { parseTrits, formatTrits } from "./sequence.js";

export const BASE27 = "abcdefghijklmnopqrstuvwxyz ";

export function base27ToTrits(text) {
  if (typeof text !== "string") throw new TypeError("expected a Base27 string");
  const trits = [];
  for (const ch of text) {
    const n = BASE27.indexOf(ch);
    if (n < 0) throw new RangeError("Base27 accepts lowercase a-z and space only");
    trits.push(Math.floor(n / 9) - 1, Math.floor(n / 3) % 3 - 1, n % 3 - 1);
  }
  return trits;
}

export function tritsToBase27(trits) {
  checkTrits(trits);
  if (trits.length % 3) throw new RangeError("a Base27 symbol requires three trits");
  const chars = [];
  for (let i = 0; i < trits.length; i += 3) {
    chars.push(BASE27[(trits[i] + 1) * 9 + (trits[i + 1] + 1) * 3 + trits[i + 2] + 1]);
  }
  return chars.join("");
}

export function recover(observations, model = DEFAULT_MODEL, { method = "viterbi", frameMode = "auto", maxTrits, maxFrameBytes } = {}) {
  const result = decode(observations, model, { method });
  return { ...result, frame: encodeFrame(result.path, { mode: frameMode, maxTrits, maxFrameBytes }) };
}

export function textToSignal(text, { ime = createIME(), ...options } = {}) {
  const input = ime.restore(text, options);
  const base27 = input.cvss.toLowerCase();
  return { ...input, base27, trits: base27ToTrits(base27) };
}

export function signalToText(observations, model = DEFAULT_MODEL, { ime = createIME(), ...options } = {}) {
  if (observations.length % 3) throw new RangeError("a Base27 signal requires complete triples");
  const result = recover(observations, model, options);
  const base27 = tritsToBase27(result.path);
  return { ...result, base27, ...ime.restore(base27, { mode: "cvss" }) };
}

export {posteriorDecode,fitSignal,selectSignalModel,EdgeFilter,TritQuantizer,signalMetrics} from "./signal.js";
export {packPacket,unpackPacket,packStream,unpackStream} from "./transport.js";
export {postprocessText} from "./postprocess.js";

export {solveSequence,GENERAL_LIMITS,KifaError} from "./general.js";

export {trainDictionary,cvnssAdapter,reconstructEncode,reconstructDecode,RECONSTRUCTION_LIMITS} from "./reconstruction.js";

export {trainPredictor,hmmPredictor,predictiveEncode,predictiveDecode,PREDICTIVE_LIMIT} from "./predictive.js";

export {trainNeural,NEURAL_PROFILE} from "./neural.js";

export {KnowledgeStore,KNOWLEDGE_LIMITS} from "./knowledge.js";

export {bytesToPredictiveTrits,universalEncode,universalDecode,knowledgeOptions} from "./universal.js";

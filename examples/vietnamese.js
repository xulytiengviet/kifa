import assert from "node:assert/strict";
import {
  base27ToTrits, converter, createIME, decodeFrame, demoCorpus, signalToText, textToSignal, trainNGram, tritsToBase27
} from "../src/index.js";

const heldOut = "tôi yêu tiếng Việt";
const training = demoCorpus.filter(sentence => sentence !== heldOut);
const ime = createIME(training);
const cleanTraining = training.map(sentence => base27ToTrits(converter.fromCqn(sentence.toLowerCase()).cvss));
const uniform = [1 / 3, 1 / 3, 1 / 3];
const model = {
  initial: uniform, transition: [uniform, uniform, uniform],
  emission: [[0.9, 0.05, 0.05], [0.05, 0.9, 0.05], [0.05, 0.05, 0.9]],
  weight: 0.9, ngram: trainNGram(cleanTraining, { order: 5, alpha: 0.2 })
};
const encoded = textToSignal("tooi yeeu tieengs Vieetj", { ime, mode: "telex" });
const observed = [...encoded.trits];
observed[32] = -1;
assert.notEqual(observed[32], encoded.trits[32]);
const recovered = signalToText(observed, model, { ime, method: "astar" });
assert.deepEqual(decodeFrame(recovered.frame), encoded.trits);
assert.equal(recovered.text, heldOut.toLowerCase());
console.log(JSON.stringify({
  input: encoded.text, transmitted: encoded.base27, received: tritsToBase27(observed),
  recovered: recovered.base27, restoredText: recovered.text,
  trits: encoded.trits.length, frameBytes: recovered.frame.length,
  cvssExample: ime.restore("ses", { mode: "cvss" }).tokens[0]
}, null, 2));

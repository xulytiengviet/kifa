import test from "node:test";
import assert from "node:assert/strict";
import {
  converter, createIME, decodeFrame, recover, signalToText, textToSignal, tritsToBase27
} from "../src/index.js";

const ime = createIME();

test("each input mode and mixed typing reconstruct one Unicode NFC sentence", () => {
  const expected = "tôi yêu tiếng Việt";
  for (const [mode, input] of [
    ["plain", "toi yeu tieng Viet"], ["telex", "tooi yeeu tieengs Vieetj"],
    ["vni", "to6i ye6u tie6ng1 Vie6t5"], ["vni", "toi6 yeu6 tieng61 Viet65"],
    ["cvss", "toiy iwy tizb Vidf"], ["unicode", expected.normalize("NFD")],
    ["auto", "tooi ye6u tieng Vidf"]
  ]) {
    const out = ime.restore(input, { mode });
    assert.equal(out.text, expected);
    assert.equal(out.cvss, "toiy iwy tizb Vidf");
  }
});

test("productive Telex and VNI outside the corpus; preserve layout and unknown tokens", () => {
  const fresh = createIME([]);
  assert.equal(fresh.restore("aa dd a1", { mode: "auto" }).text, "â đ á");
  assert.equal(fresh.restore("nghieeng", { mode: "telex" }).text, "nghiêng");
  assert.equal(fresh.restore("nghie6ng", { mode: "vni" }).text, "nghiêng");
  assert.equal(ime.restore("Tooi,\t  ESP32-S3!\nAPI_v2 iPhone.").text, "Tôi,\t  ESP32-S3!\nAPI_v2 iPhone.");
  assert.equal(ime.restore("XIN CHAOF").text, "XIN CHÀO");
  assert.equal(ime.restore("tiengg Viet", { mode: "plain" }).text, "tiengg Việt");
  assert.equal(ime.restore("tiengg Viet", { mode: "plain", correct: true }).text, "tiếng Việt");
});

test("word context resolves accents and exposes next-syllable probabilities", () => {
  const custom = createIME(["con ma về", "con ma đi", "ba má về", "ba má tôi"]);
  assert.equal(custom.restore("con ma", { mode: "plain" }).text, "con ma");
  assert.equal(custom.restore("ba ma", { mode: "plain" }).text, "ba má");
  assert.equal(ime.predictNext("sinh ")[0].word, "viên");
  assert.deepEqual(ime.predictNext("sinh\n"), ime.predictNext(""));
  assert.deepEqual(ime.predictNext("học", { limit: 0 }), []);
});

test("all five critical codes expose the original alternatives, context may override the canonical choice", () => {
  assert.equal(converter.selfTest().ok, true);
  assert.equal(converter.audit().ambiguityGroups, 56);
  const neutral = createIME([]);
  for (const input of ["hed", "ses", "mod", "mof", "vos"]) {
    const info = converter.inspectWord(input);
    const token = neutral.restore(input, { mode: "cvss" }).tokens[0];
    assert.equal(token.selected, info.selected);
    assert.deepEqual(token.candidates, [...info.candidates]);
    assert.equal(token.cvss.critical, true);
  }
  const custom = createIME(["tôi soec", "tôi soec", "em sẽ"]);
  assert.equal(custom.restore("toiy ses", { mode: "cvss" }).text, "tôi soec");
  assert.equal(custom.restore("em ses", { mode: "cvss" }).text, "em sẽ");
});

test("text/signal bridge and frame cover the same recovered path", () => {
  const identity = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  const uniform = [1 / 3, 1 / 3, 1 / 3];
  const channel = { initial: uniform, transition: [uniform, uniform, uniform], emission: identity };
  const input = textToSignal("Tôi yêu tiếng Việt", { ime });
  for (const method of ["viterbi", "dijkstra", "astar"]) {
    const out = signalToText(input.trits, channel, { ime, method, frameMode: "huffman" });
    assert.equal(out.frame[4], 1);
    assert.equal(out.text, "tôi yêu tiếng việt");
    assert.equal(out.base27, input.base27);
    assert.equal(tritsToBase27(decodeFrame(out.frame)), input.base27);
    assert.deepEqual(recover(input.trits, channel, { method }).path, out.path);
  }
  assert.throws(() => textToSignal("Tôi!", { ime }), /Base27/);
  assert.throws(() => signalToText([1], channel, { ime }), /triples/);
});

import converter from "./converter.js";
import { demoCorpus } from "./corpus.js";
import { search } from "./search.js";
import { fold, oneEdit, productiveCandidates, typingKeys } from "./typing.js";

const BOS = "";
const modes = ["auto", "unicode", "plain", "telex", "vni", "cvss"];
const isWord = part => /^[\p{L}\p{M}\p{N}_]/u.test(part);
const boundary = part => /[^\p{Zs}\t]/u.test(part);
const partsOf = text => text.normalize("NFC").match(/[\p{L}\p{M}\p{N}_]+|[^\p{L}\p{M}\p{N}_]+/gu) ?? [];

function recase(input, word) {
  if (input === input.toUpperCase() && input !== input.toLowerCase()) return word.toUpperCase();
  if (input[0] !== input[0].toLowerCase()) return word[0].toUpperCase() + word.slice(1);
  return word;
}

function encodeLiteral(input) {
  const code = converter.fromCqn(input).cvss;
  const info = converter.inspectWord(code.toLowerCase());
  return info.sources.length && info.candidates.includes(input.toLowerCase()) ? code : input;
}

function indexWord(index, key, word) {
  if (!index.has(key)) index.set(key, new Set());
  index.get(key).add(word);
}

export function createIME(sentences = demoCorpus) {
  const unigrams = new Map();
  const bigrams = new Map();
  const outgoing = new Map();
  let total = 0;
  for (const sentence of sentences) {
    let previous = BOS;
    for (const part of partsOf(sentence.toLowerCase())) {
      if (!isWord(part)) {
        if (boundary(part)) previous = BOS;
        continue;
      }
      unigrams.set(part, (unigrams.get(part) ?? 0) + 1);
      if (!bigrams.has(previous)) bigrams.set(previous, new Map());
      const row = bigrams.get(previous);
      row.set(part, (row.get(part) ?? 0) + 1);
      outgoing.set(previous, (outgoing.get(previous) ?? 0) + 1);
      total++;
      previous = part;
    }
  }
  const keys = { plain: new Map(), telex: new Map(), vni: new Map() };
  for (const word of unigrams.keys()) {
    indexWord(keys.plain, fold(word), word);
    for (const mode of ["telex", "vni"]) {
      for (const key of typingKeys(word, mode)) indexWord(keys[mode], key, word);
    }
  }

  function probability(previous, word) {
    const unigram = ((unigrams.get(word) ?? 0) + 0.5) / (total + 0.5 * (unigrams.size + 1));
    return ((bigrams.get(previous)?.get(word) ?? 0) + 2 * unigram) / ((outgoing.get(previous) ?? 0) + 2);
  }

  function candidates(input, mode, correct) {
    const word = input.toLowerCase();
    const choices = new Map();
    function add(word, source, penalty = 0) {
      if (penalty < (choices.get(word)?.penalty ?? Infinity)) choices.set(word, { word, source, penalty });
    }
    let audit;
    if (mode === "unicode" || /[^a-z0-9]/.test(word)) {
      add(word, "literal");
    } else {
      if (mode === "plain" || mode === "auto") {
        for (const item of keys.plain.get(word) ?? []) add(item, "plain", item === word ? 0 : 0.15);
      }
      for (const channel of ["telex", "vni"]) {
        if (mode !== "auto" && mode !== channel) continue;
        const known = keys[channel].get(word);
        for (const item of known ?? []) add(item, channel);
        const marker = channel === "vni" ? /[1-9]/ : /aa|aw|dd|ee|oo|ow|uw/;
        if (!known && (mode === channel || marker.test(word))) {
          for (const item of productiveCandidates(word, channel)) add(item, channel, 0.1);
        }
      }
      if ((mode === "cvss" || mode === "auto") && /^[a-z]+$/.test(word)) {
        const info = converter.inspectWord(word);
        if (info.sources.length) {
          for (const item of info.candidates) {
            if (mode === "auto" && !unigrams.has(item)) continue;
            add(item, "cvss", (mode === "auto" ? 0.2 : 0) + (item === info.selected ? 0 : 0.25));
          }
          if (mode === "cvss" || choices.has(info.selected)) {
            audit = { canonical: info.selected, critical: info.critical, candidates: [...info.candidates] };
          }
        }
      }
      if (correct && !choices.size && word.length >= 3 && /^[a-z]+$/.test(word) &&
          (mode === "auto" || mode === "plain")) {
        for (const [key, values] of keys.plain) {
          if (oneEdit(word, key)) for (const item of values) add(item, "edit", 1.5);
        }
        if (choices.size) add(word, "literal", 1.5);
      }
    }
    if (!choices.size) add(word, "literal");
    return { input, choices, audit };
  }

  function restore(text, { mode = "auto", correct = false } = {}) {
    if (!modes.includes(mode)) throw new RangeError("invalid IME mode");
    const parts = partsOf(text);
    const cqn = [...parts];
    const cvss = [...parts];
    const tokens = [];
    let group = [];
    function flush() {
      if (!group.length) return;
      const graph = {
        length: group.length, start: BOS,
        edges(t, previous) {
          return Array.from(group[t].choices.values(), ({ word, penalty }) => ({
            label: word, state: word, cost: penalty - Math.log(probability(previous, word))
          }));
        }
      };
      const { path } = search(graph);
      group.forEach(({ index, input, choices, audit }, i) => {
        const selected = choices.get(path[i]);
        const literal = selected.source === "literal";
        cqn[index] = literal ? input : recase(input, selected.word);
        cvss[index] = literal ? encodeLiteral(input) : converter.fromCqn(cqn[index]).cvss;
        tokens.push({ input, selected: cqn[index], source: selected.source,
          candidates: Array.from(choices.keys()), ...(audit && { cvss: audit }) });
      });
      group = [];
    }
    parts.forEach((part, index) => {
      if (isWord(part)) group.push({ index, ...candidates(part, mode, correct) });
      else if (boundary(part)) flush();
    });
    flush();
    return { text: cqn.join(""), cvss: cvss.join(""), tokens };
  }

  function predictNext(text, { limit = 5, ...options } = {}) {
    if (!Number.isSafeInteger(limit) || limit < 0) throw new RangeError("invalid suggestion limit");
    const parts = partsOf(restore(text, options).text.replace(/[\p{Zs}\t]+$/u, ""));
    const last = parts.at(-1);
    const previous = last && isWord(last) ? last.toLowerCase() : BOS;
    return Array.from(unigrams.keys(), word => ({ word, probability: probability(previous, word) }))
      .sort((a, b) => b.probability - a.probability || a.word.localeCompare(b.word, "vi")).slice(0, limit);
  }
  return { restore, predictNext };
}

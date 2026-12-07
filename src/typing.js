import converter from "./converter.js";

const toneMarks = ["", "\u0301", "\u0300", "\u0309", "\u0303", "\u0323"];
const telexTones = ["", "s", "f", "r", "x", "j"];
const shapes = {
  telex: { "ă": "aw", "â": "aa", "ê": "ee", "ô": "oo", "ơ": "ow", "ư": "uw", "đ": "dd" },
  vni: { "ă": "a8", "â": "a6", "ê": "e6", "ô": "o6", "ơ": "o7", "ư": "u7", "đ": "d9" }
};

export function fold(word) {
  return word.normalize("NFD").replace(/\p{M}/gu, "").replaceAll("đ", "d");
}

// Enumerate accepted key streams for a spelling. A tone can immediately
// follow its vowel or be deferred to the end of the syllable.
export function typingKeys(word, mode) {
  let body = "";
  let tonePos = 0;
  let tone = "";
  for (const letter of word) {
    let base = letter.normalize("NFD");
    for (let i = 1; i < toneMarks.length; i++) {
      if (!base.includes(toneMarks[i])) continue;
      base = base.replace(toneMarks[i], "");
      tone = mode === "telex" ? telexTones[i] : String(i);
      break;
    }
    const shaped = base.normalize("NFC");
    body += shapes[mode][shaped] ?? shaped;
    if (base !== letter.normalize("NFD")) tonePos = body.length;
  }
  const forms = new Set([body + tone, body.slice(0, tonePos) + tone + body.slice(tonePos)]);
  for (const form of [...forms]) {
    forms.add(mode === "telex" ? form.replace("uwow", "uow") : form.replace("u7o7", "uo7"));
  }
  if (mode === "vni") {
    for (const form of [...forms]) {
      const keys = form.match(/[6789]/g) ?? [];
      if (keys.length) forms.add(fold(word) + keys.join("") + tone);
    }
  }
  return forms;
}

function restoreShapes(input, mode) {
  let body = input;
  for (const [letter, keys] of Object.entries(shapes[mode])) body = body.replaceAll(keys, letter);
  if (mode === "vni") {
    // Deferred shape keys act on the last compatible unmodified letter.
    for (const [key, pairs] of [["6", { a: "â", e: "ê", o: "ô" }], ["7", { u: "ư", o: "ơ" }],
      ["8", { a: "ă" }], ["9", { d: "đ" }]]) {
      while (body.endsWith(key)) {
        const letters = [...body.slice(0, -1)];
        const pos = letters.findLastIndex(letter => Object.hasOwn(pairs, letter));
        if (pos === -1) return [];
        letters[pos] = pairs[letters[pos]];
        body = letters.join("");
      }
    }
  }
  return [...new Set([body, body.replace("uơ", "ươ")])];
}

// New syllables outside the word corpus are accepted when the keystrokes
// regenerate the spelling and the converter recognizes its rime.
export function productiveCandidates(input, mode) {
  if (!/^[a-z0-9]{1,24}$/.test(input)) return [];
  const tones = mode === "telex" ? telexTones : ["", "1", "2", "3", "4", "5"];
  const options = [[input, 0]];
  for (let i = 1; i < input.length; i++) {
    const tone = tones.indexOf(input[i]);
    if (tone > 0) options.push([input.slice(0, i) + input.slice(i + 1), tone]);
  }
  const words = new Set();
  for (const [bare, tone] of options) {
    for (const body of restoreShapes(bare, mode)) {
      if (body === input || !/^[a-zăâêôơưđ]+$/.test(body)) continue;
      const letters = [...body];
      const positions = tone ? letters.flatMap((c, i) => /[aeiouyăâêôơư]/.test(c) ? [i] : []) : [-1];
      for (const i of positions) {
        const marked = [...letters];
        if (i >= 0) marked[i] += toneMarks[tone];
        const word = marked.join("").normalize("NFC");
        if (!typingKeys(word, mode).has(input)) continue;
        if (word.length === 1) words.add(word);
        else {
          const info = converter.inspectWord(converter.fromCqn(word).cvss);
          if (info.sources.length && info.candidates.includes(word)) words.add(word);
        }
      }
    }
  }
  return [...words];
}

// Exact threshold-one Levenshtein distance test on folded Latin syllables.
export function oneEdit(a, b) {
  if (Math.abs(a.length - b.length) > 1 || a === b) return false;
  if (a.length > b.length) return oneEdit(b, a);
  let edits = 0;
  let i = 0;
  let j = 0;
  while (j < b.length) {
    if (a[i] === b[j]) i++;
    else {
      if (++edits > 1) return false;
      if (a.length === b.length) i++;
    }
    j++;
  }
  return true;
}

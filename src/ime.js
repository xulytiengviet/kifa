import converter from "./converter.js";
import { demoCorpus } from "./corpus.js";
import { contextCorpus } from "./context-corpus.js";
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

export function createIME(sentences = demoCorpus, { contextual = false, counts = null, smoothing = [2,3], maxCandidates = 16, correctKnown = false, observedWeight=0, unknownEditPenalty=2.5, knownEditPenalty=7 } = {}) {
  if (!Array.isArray(smoothing) || smoothing.length!==2 || smoothing.some(v=>!Number.isFinite(v)||v<=0) || !Number.isInteger(maxCandidates) || maxCandidates<2 || maxCandidates>32) throw new RangeError("invalid language model parameters");
  if(![observedWeight,unknownEditPenalty,knownEditPenalty].every(x=>Number.isFinite(x)&&x>=0&&x<=20))throw new RangeError("invalid adaptive weights");
  const unigrams = new Map();
  const bigrams = new Map();
  const outgoing = new Map();
  const triples = new Map();
  const pairTotals = new Map();
  const pairKey = (a,b) => a + "\u0000" + b;
  let total = 0;
  for (const sentence of sentences) {
    let previous = BOS, older = BOS;
    for (const part of partsOf(sentence.toLowerCase())) {
      if (!isWord(part)) {
        if (boundary(part)) previous = older = BOS;
        continue;
      }
      unigrams.set(part, (unigrams.get(part) ?? 0) + 1);
      if (!bigrams.has(previous)) bigrams.set(previous, new Map());
      const row = bigrams.get(previous);
      row.set(part, (row.get(part) ?? 0) + 1);
      outgoing.set(previous, (outgoing.get(previous) ?? 0) + 1);
      const pair = pairKey(older, previous);
      if (!triples.has(pair)) triples.set(pair, new Map());
      const tri = triples.get(pair);
      tri.set(part, (tri.get(part) ?? 0) + 1);
      pairTotals.set(pair, (pairTotals.get(pair) ?? 0) + 1);
      total++;
      older = previous;
      previous = part;
    }
  }
  if (counts) {
    const vocab=counts.words.map(row=>row[0]);
    for(let i=1;i<vocab.length;i++){unigrams.set(vocab[i],counts.words[i][1]);total+=counts.words[i][1];}
    for(const [a,b,n] of counts.bigrams){const prev=vocab[a],word=vocab[b];if(!bigrams.has(prev))bigrams.set(prev,new Map());bigrams.get(prev).set(word,n);outgoing.set(prev,(outgoing.get(prev)??0)+n);}
    for(const [a,b,c,n] of counts.trigrams){const pair=pairKey(vocab[a],vocab[b]);if(!triples.has(pair))triples.set(pair,new Map());triples.get(pair).set(vocab[c],n);pairTotals.set(pair,(pairTotals.get(pair)??0)+n);}
  }
  const keys = { plain: new Map(), telex: new Map(), vni: new Map() };
  for (const word of unigrams.keys()) {
    indexWord(keys.plain, fold(word), word);
    for (const mode of ["telex", "vni"]) {
      for (const key of typingKeys(word, mode)) indexWord(keys[mode], key, word);
    }
  }

  // Conditional evidence using the *observed* (unaccented) neighbors.
  // Build only when enabled. Counts are from the same train-only model.
  const observed=new Map(), fcache=new Map();
  const folded=w=>{let v=fcache.get(w);if(v===undefined){v=fold(w);fcache.set(w,v);}return v;};
  const keyOf=(l,w,r)=>[l,w,r].join("\u0000");
  function addObserved(l,w,r,n){
    const fw=folded(w);if((keys.plain.get(fw)?.size??0)<2)return;
    const k=keyOf(l,fw,r);let row=observed.get(k);
    if(!row){row={n:0,counts:new Map()};observed.set(k,row);}
    row.n+=n;row.counts.set(w,(row.counts.get(w)??0)+n);
  }
  if(observedWeight>0&&counts){
    const vocab=counts.words.map(row=>row[0]);
    for(const [a,b,n] of counts.bigrams){const l=vocab[a],r=vocab[b];addObserved(folded(l),r,"*",n);if(a)addObserved("*",l,folded(r),n);}
    for(const [a,b,c,n] of counts.trigrams)if(b)addObserved(folded(vocab[a]),vocab[b],folded(vocab[c]),n);
  }
  const foldTotals=new Map();
  for(const [k,ws] of keys.plain){let n=0;for(const w of ws)n+=unigrams.get(w)??0;foldTotals.set(k,n);}
  function observedPenalty(left,w,right){
    if(!observedWeight)return 0;
    const fw=folded(w),options=keys.plain.get(fw);if(!options||options.size<2)return 0;
    const base=((unigrams.get(w)??0)+.5)/((foldTotals.get(fw)??0)+.5*options.size);
    const estimate=(row,prior,s)=>row?((row.counts.get(w)??0)+s*prior)/(row.n+s):prior;
    const l=observed.get(keyOf(left,fw,"*")),r=observed.get(keyOf("*",fw,right));
    const back=(estimate(l,base,12)+estimate(r,base,12))/2;
    const joint=estimate(observed.get(keyOf(left,fw,right)),back,8);
    return -observedWeight*Math.log(Math.max(joint,1e-12));
  }
  function probability(previous, word) {
    const unigram = ((unigrams.get(word) ?? 0) + 0.5) / (total + 0.5 * (unigrams.size + 1));
    return ((bigrams.get(previous)?.get(word) ?? 0) + smoothing[0] * unigram) / ((outgoing.get(previous) ?? 0) + smoothing[0]);
  }

  function contextualProbability(older, previous, word) {
    const pair = pairKey(older, previous);
    return ((triples.get(pair)?.get(word) ?? 0) + smoothing[1] * probability(previous, word)) / ((pairTotals.get(pair) ?? 0) + smoothing[1]);
  }
  const editIndex = new Map();
  const deletes = word => new Set([word, ...Array.from(word, (_, i) => word.slice(0,i)+word.slice(i+1))]);
  if (contextual || counts) for (const key of keys.plain.keys()) if (/^[a-z]{2,24}$/.test(key)) for (const variant of deletes(key)) indexWord(editIndex, variant, key);
  function nearby(word) {
    const found = new Set();
    for (const variant of deletes(word)) for (const key of editIndex.get(variant) ?? []) if (oneEdit(word,key)) found.add(key);
    for (let i=0;i<word.length-1;i++) {
      const key=word.slice(0,i)+word[i+1]+word[i]+word.slice(i+2);
      if (key!==word && keys.plain.has(key)) found.add(key);
    }
    return [...found].sort((a,b)=>Math.max(...[...keys.plain.get(b)].map(w=>unigrams.get(w)??0))-Math.max(...[...keys.plain.get(a)].map(w=>unigrams.get(w)??0)) || a.localeCompare(b,"vi")).slice(0,64);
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
      if ((contextual || counts) && correct && (!choices.size || correctKnown) && /^[a-z]{3,24}$/.test(word) && (mode === "auto" || mode === "plain")) {
        const known=choices.size>0;
        for (const key of nearby(word)) for (const item of keys.plain.get(key)) add(item, "edit", known?knownEditPenalty:unknownEditPenalty);
        if(!known) add(word, "literal", 0);
      } else if (correct && !choices.size && word.length >= 3 && /^[a-z]+$/.test(word) &&
          (mode === "auto" || mode === "plain")) {
        for (const [key, values] of keys.plain) {
          if (oneEdit(word, key)) for (const item of values) add(item, "edit", 1.5);
        }
        if (choices.size) add(word, "literal", 1.5);
      }
    }
    if (!choices.size) add(word, "literal");
    if ((contextual || counts) && choices.size > maxCandidates) {
      const ranked = [...choices.values()].sort((a,b)=> a.penalty-b.penalty || (unigrams.get(b.word)??0)-(unigrams.get(a.word)??0) || a.word.localeCompare(b.word,"vi"));
      const literal = choices.get(word);
      const keep=ranked.slice(0,maxCandidates);
      if(literal&&!keep.includes(literal))keep[keep.length-1]=literal;
      choices.clear(); for (const c of keep) choices.set(c.word,c);
    }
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
      // Exact Viterbi on the bounded candidate lattice, retaining two prior syllables.
      const evidence=group.map((g,i)=>new Map([...g.choices.keys()].map(w=>[w,mode==="plain"?observedPenalty(i?folded(group[i-1].input.toLowerCase()):BOS,w,i+1<group.length?folded(group[i+1].input.toLowerCase()):"*"):0])));
      const contextualGraph = { length: group.length, start: pairKey(BOS,BOS),
        edges(t, state) {
          const [older, previous] = state.split("\u0000");
          return Array.from(group[t].choices.values(), ({word,penalty}) => ({label:word,state:pairKey(previous,word),cost:penalty-Math.log(contextualProbability(older,previous,word))+(evidence[t].get(word)??0)}));
        }
      };
      const { path } = search(contextual ? contextualGraph : graph);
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

  const frequent=[...unigrams.keys()].sort((a,b)=>unigrams.get(b)-unigrams.get(a)||a.localeCompare(b,"vi")).slice(0,256);
  function predictNext(text, { limit = 5, ...options } = {}) {
    if (!Number.isSafeInteger(limit) || limit < 0) throw new RangeError("invalid suggestion limit");
    const parts = partsOf(restore(text, options).text.replace(/[\p{Zs}\t]+$/u, ""));
    const last = parts.at(-1);
    const previous = last && isWord(last) ? last.toLowerCase() : BOS;
    const older=previous&&parts.length>=3&&!boundary(parts.at(-2))&&isWord(parts.at(-3))?parts.at(-3).toLowerCase():BOS;
    const pool=contextual&&limit<=256?new Set([...frequent,...(bigrams.get(previous)?.keys()??[]),...(triples.get(pairKey(older,previous))?.keys()??[])]):unigrams.keys();
    return Array.from(pool, word => ({ word, probability: contextual?contextualProbability(older,previous,word):probability(previous,word) }))
      .sort((a, b) => b.probability - a.probability || a.word.localeCompare(b.word, "vi")).slice(0, limit);
  }
  return { restore, predictNext };
}

// Optional contextual engine; legacy createIME() remains unchanged for existing consumers.
export function createContextIME(sentences = [...demoCorpus, ...contextCorpus]) { return createIME(sentences, {contextual:true}); }

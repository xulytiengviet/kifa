import { fold } from "./typing.js";
const syllables = text => text.normalize("NFC").toLowerCase().match(/[\p{L}\p{M}\p{N}_]+/gu) ?? [];
function distance(a,b) {
  let prev = Array.from({length:b.length+1},(_,j)=>j);
  for(let i=1;i<=a.length;i++) {
    const row=[i];
    for(let j=1;j<=b.length;j++) row[j]=Math.min(prev[j]+1,row[j-1]+1,prev[j-1]+Number(a[i-1]!==b[j-1]));
    prev=row;
  }
  return prev[b.length];
}
// Syllable error rate (SER) and folded SER: accents vs spelling; reference required.
export function evaluateText(actual, reference) {
  if(typeof actual!=="string" || typeof reference!=="string" || actual.length>4000 || reference.length>4000) throw new RangeError("Text must be at most 4000 characters");
  const a=syllables(actual), b=syllables(reference);
  const errors=distance(a,b), spellingErrors=distance(a.map(fold),b.map(fold));
  return {referenceCount:b.length,errors,spellingErrors,ser:b.length?errors/b.length:null,spellingSer:b.length?spellingErrors/b.length:null};
}

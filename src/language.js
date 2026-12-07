import {createContextIME,createIME} from "./ime.js";
import {evaluateText} from "./ime-evaluation.js";
export const MAX_MODEL_BYTES=24*1024*1024;
export const VCOR_REVISION="12755876b4e60dd2d1e502696ea312471c023020",VCOR_MANIFEST="50a66f01521b5384aae5275b1fb32f87d9b7ea3fd5278d2df4f0a38a2d9a0bf5";
const int=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
export function validateModel(m){
  if(!m||m.schema!=="kifa-ngram-v1"||m.dataset!=="Vcorplus-20M"||m.version!=="1.0.0"||m.revision!==VCOR_REVISION||m.manifestSha256!==VCOR_MANIFEST)throw new TypeError("model provenance");
  if(!Array.isArray(m.words)||m.words.length<2||m.words.length>20001||!Array.isArray(m.bigrams)||m.bigrams.length>350000||!Array.isArray(m.trigrams)||m.trigrams.length>450000)throw new RangeError("model table limits");
  const seen=new Set();let total=0;
  for(let i=0;i<m.words.length;i++){const r=m.words[i];if(!Array.isArray(r)||r.length!==2)throw new TypeError("vocabulary row");const [w,n]=r;if(typeof w!=="string"||(i===0?(w!==""||n!==0):(!/^[\p{L}\p{M}]{1,32}$/u.test(w)||w!==w.toLowerCase()||w!==w.normalize("NFC")||!int(n,1,40000000)))||seen.has(w))throw new TypeError("invalid vocabulary");seen.add(w);total+=n;}
  if(total>40000000)throw new RangeError("token count");
  for(const [rows,k] of [[m.bigrams,2],[m.trigrams,3]]){let last=-1;for(const r of rows){if(!Array.isArray(r)||r.length!==k+1||!int(r[k],1,40000000))throw new TypeError("ngram row");let code=0;for(let i=0;i<k;i++){if(!int(r[i],i===k-1?1:0,m.words.length-1))throw new TypeError("word ID");code=code*m.words.length+r[i];}if(code<=last)throw new TypeError("duplicate or unordered ngram");last=code;}}
  return m;
}
export function createVcorIME(model,{smoothing=[2,3],contextual=true,maxCandidates=24,correctKnown=false,observedWeight=0,unknownEditPenalty=2.5,knownEditPenalty=7}={}){
 return createIME([],{counts:validateModel(model),contextual,smoothing,maxCandidates,correctKnown,observedWeight,unknownEditPenalty,knownEditPenalty});
}
const protectedPattern=/(?:https?:\/\/|www\.)[^\s<>]+|[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}|(?<![\p{L}\p{N}_])(?:[A-Za-z]+[0-9][A-Za-z0-9_./-]*|[A-Za-z0-9]+_[A-Za-z0-9_]+|[0-9]+(?:[.,:/-][0-9]+)*)(?![\p{L}\p{N}_])/gu;
export class KiFa{
 constructor({model=null,smoothing,correctKnown=false}={}){this.engine=model?createVcorIME(model,{smoothing,correctKnown}):createContextIME();this.model=model?"Vcorplus-20M/1.0.0":"builtin-sample";this.legacy=createIME();}
 normalize(text){if(typeof text!=="string"||text.length>4000)throw new RangeError("text limit 4000 UTF-16 units");return text.normalize("NFC");}
 process(text,{mode="plain",correct=false,preserve=true}={}){
  const normalized=this.normalize(text),engine=mode==="plain"?this.engine:this.legacy,chunks=[],tokens=[],protectedSpans=[];let cursor=0;
  const append=s=>{const r=engine.restore(s,{mode,correct});chunks.push(r);tokens.push(...r.tokens);};
  if(preserve&&mode==="plain")for(const match of normalized.matchAll(protectedPattern)){append(normalized.slice(cursor,match.index));chunks.push({text:match[0],cvss:match[0]});protectedSpans.push({start:match.index,end:match.index+match[0].length,text:match[0]});cursor=match.index+match[0].length;}
  append(normalized.slice(cursor));
  return {text:chunks.map(r=>r.text).join(""),cvss:chunks.map(r=>r.cvss).join(""),tokens,protectedSpans,model:mode==="plain"?this.model:"legacy",edits:tokens.filter(t=>t.source==="edit").length,warnings:this.model==="builtin-sample"||mode!=="plain"?["Demo corpus, not a production model"]:[]};
 }
 restore(text,options={}){return this.process(text,options);}
 correct(text,options={}){return this.process(text,{...options,correct:true});}
 predict(text,options={}){this.normalize(text);return (options.mode&&options.mode!=="plain"?this.legacy:this.engine).predictNext(text,{mode:"plain",...options});}
 evaluate(actual,reference){return evaluateText(actual,reference);}
 explain(text,options={}){const r=this.process(text,options);return {model:r.model,tokens:r.tokens,protectedSpans:r.protectedSpans,warnings:r.warnings};}
}
export async function readVerifiedModel(bytes,expected){
 if(!(bytes instanceof Uint8Array)||bytes.byteLength>MAX_MODEL_BYTES||!/^[a-f0-9]{64}$/.test(expected))throw new RangeError("model byte/digest limit");
 const snapshot=bytes.slice(),hash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",snapshot)),b=>b.toString(16).padStart(2,"0")).join("");
 if(hash!==expected)throw new Error("model digest mismatch");return validateModel(JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(snapshot)));
}

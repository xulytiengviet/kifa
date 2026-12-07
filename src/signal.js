import {forwardBackward,decode} from "./hmm.js";
import {DEFAULT_MODEL,checkTrits,compileModel,trainNGram} from "./model.js";
const MAX=16384, states=[-1,0,1];
const bound=(x,n,min=0)=>{if(!Number.isSafeInteger(x)||x<min||x>n)throw new RangeError("resource limit");return x;};
const argmax=p=>p.indexOf(Math.max(...p));
const rows=()=>Array.from({length:3},()=>[0,0,0]);
const norm=p=>{const s=p.reduce((a,b)=>a+b,0);if(!(s>0))throw new RangeError("impossible observation");return p.map(x=>x/s);};
function checkModel(model){compileModel(model);if(model.weight&&model.ngram.order>5)throw new RangeError("signal API order <=5");return model;}
function checked(x){checkTrits(x);bound(x.length,MAX);return x;}
export function posteriorDecode(observations,model=DEFAULT_MODEL,{threshold=.8}={}){
 checked(observations);checkModel(model);if(!Number.isFinite(threshold)||threshold<0||threshold>1)throw new RangeError("threshold");
 const {posterior,logLikelihood}=forwardBackward(observations,model),path=posterior.map(p=>argmax(p)-1),confidence=posterior.map(p=>Math.max(...p));
 return {path,posterior,confidence,uncertain:confidence.map(p=>p<threshold),expectedErrors:confidence.reduce((s,p)=>s+1-p,0),logLikelihood};
}
// Fit from labeled paired data ONLY; additive smoothing avoids zeros.
export function fitSignal(pairs,{alpha=.5,order=3}={}){
 if(!Array.isArray(pairs)||!pairs.length||pairs.length>4096||!Number.isFinite(alpha)||alpha<=0||alpha>100||!Number.isInteger(order)||order<1||order>5)throw new RangeError("training options");
 const initial=[alpha,alpha,alpha],transition=rows().map(r=>r.map(()=>alpha)),emission=rows().map(r=>r.map(()=>alpha));let total=0;
 for(const {clean,noisy} of pairs){checked(clean);checked(noisy);if(!clean.length||clean.length!==noisy.length)throw new RangeError("pair length");total+=clean.length;bound(total,2_000_000);initial[clean[0]+1]++;for(let i=0;i<clean.length;i++){emission[clean[i]+1][noisy[i]+1]++;if(i)transition[clean[i-1]+1][clean[i]+1]++;}}
 return {initial:norm(initial),transition:transition.map(norm),emission:emission.map(norm),ngram:trainNGram(pairs.map(p=>p.clean),{order,alpha}),weight:0};
}
export function selectSignalModel(model,validation,{weights=[0,.25,.5,.75,1],objective="posterior"}={}){
 checkModel(model);if(!Array.isArray(validation)||!validation.length||validation.length>4096||!Array.isArray(weights)||!weights.length||weights.length>21||!["posterior","viterbi"].includes(objective))throw new RangeError("validation options");
 let total=0;for(const p of validation){checked(p.clean);checked(p.noisy);if(!p.clean.length||p.clean.length!==p.noisy.length)throw new RangeError("pair length");total+=p.clean.length;bound(total,250000);}
 const scores=weights.map(weight=>{const candidate={...model,weight};checkModel(candidate);let errors=0;for(const p of validation){const r=objective==="posterior"?posteriorDecode(p.noisy,candidate):decode(p.noisy,candidate);errors+=r.path.reduce((n,v,i)=>n+Number(v!==p.clean[i]),0);}return {weight,errors,ter:errors/total};}).sort((a,b)=>a.errors-b.errors||a.weight-b.weight);
 return {model:{...model,weight:scores[0].weight},scores,objective,total};
}
// Causal filtering, O(1) state, independent sensor emissions conditional on state.
export class EdgeFilter{
 constructor(model=DEFAULT_MODEL,{emissions=[model.emission],threshold=.8}={}){
  checkModel(model);if(model.weight)throw new RangeError("EdgeFilter supports first-order HMM only");if(!Array.isArray(emissions)||emissions.length<1||emissions.length>8||!Number.isFinite(threshold)||threshold<0||threshold>1)throw new RangeError("sensor options");
  for(const emission of emissions)compileModel({...model,emission});
  this.model=structuredClone(model);this.emissions=structuredClone(emissions);this.threshold=threshold;this.reset();
 }
 reset(){this.p=null;}
 push(input){
  const values=Array.isArray(input)?input:[input];if(values.length!==this.emissions.length||values.some(v=>v!==null&&!states.includes(v)))throw new RangeError("sensor observation");
  const prior=this.p?states.map((_,j)=>this.p.reduce((s,p,i)=>s+p*this.model.transition[i][j],0)):this.model.initial;
  const log=prior.map((p,j)=>Math.log(p)+values.reduce((s,v,i)=>s+(v===null?0:Math.log(this.emissions[i][j][v+1])),0));
  const m=Math.max(...log);if(!Number.isFinite(m))throw new RangeError("impossible observation");this.p=norm(log.map(x=>Math.exp(x-m)));const confidence=Math.max(...this.p);return {state:argmax(this.p)-1,posterior:[...this.p],confidence,uncertain:confidence<this.threshold,missing:values.filter(v=>v===null).length};
 }
}
// Hysteresis quantizer: configured engineering units; no diagnostic inference.
export class TritQuantizer{
 constructor({low,high,hysteresis=0}={}){if(![low,high,hysteresis].every(Number.isFinite)||low>=high||hysteresis<0||2*hysteresis>=high-low)throw new RangeError("thresholds");Object.assign(this,{low,high,hysteresis});this.state=0;}
 push(x){if(x===null)return null;if(!Number.isFinite(x))throw new RangeError("sample");const {low,high,hysteresis:h}=this;
 if(x<low-h||(this.state===-1&&x<low+h))this.state=-1;else if(x>high+h||(this.state===1&&x>high-h))this.state=1;else this.state=0;return this.state;}
 reset(){this.state=0;}
}
export function signalMetrics(actual,reference){
 checked(actual);checked(reference);if(!reference.length||actual.length!==reference.length)throw new RangeError("equal nonempty sequences");
 let errors=0;const confusion=rows();for(let i=0;i<reference.length;i++){errors+=Number(actual[i]!==reference[i]);confusion[reference[i]+1][actual[i]+1]++;}
 // Positive-state contiguous events; one-to-one overlaps, report missed/false events.
 const runs=a=>{const out=[];let start=-1;for(let i=0;i<=a.length;i++){if(a[i]===1&&start<0)start=i;if(a[i]!==1&&start>=0){out.push([start,i]);start=-1;}}return out;};
 const truth=runs(reference),pred=runs(actual);let i=0,j=0,matched=0;while(i<truth.length&&j<pred.length){const a=truth[i],b=pred[j];if(a[1]<=b[0])i++;else if(b[1]<=a[0])j++;else{matched++;i++;j++;}}
 return {n:reference.length,errors,ter:errors/reference.length,confusion,events:{reference:truth.length,predicted:pred.length,matched,missed:truth.length-matched,false:pred.length-matched,recall:truth.length?matched/truth.length:null,precision:pred.length?matched/pred.length:null}};
}

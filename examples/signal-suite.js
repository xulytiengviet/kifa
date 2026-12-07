import {DEFAULT_MODEL,decode,posteriorDecode,fitSignal,selectSignalModel,EdgeFilter,signalMetrics,encodeFrame,decodeFrame,packStream,unpackStream} from "../src/index.js";
import assert from "node:assert/strict";
const rng=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const pick=(p,r)=>{const x=r();return x<p[0]?0:x<p[0]+p[1]?1:2;};
const sym=p=>Array.from({length:3},(_,i)=>Array.from({length:3},(_,j)=>i===j?p:(1-p)/2));
const cases=[{name:"matched",transition:sym(.85),emission:sym(.78)},{name:"asymmetric",transition:sym(.92),emission:[[.85,.12,.03],[.2,.7,.1],[.04,.25,.71]]},{name:"higher-order",transition:sym(.75),emission:sym(.72),higher:true},{name:"burst-noise",transition:sym(.90),emission:sym(.88),burst:true},{name:"short-events",transition:sym(.65),emission:sym(.85)}];
function make(c,seed,n){const r=rng(seed);return Array.from({length:n},()=>{let s=pick([1/3,1/3,1/3],r),older=s,burst=false;const clean=[],noisy=[],second=[];for(let t=0;t<192;t++){if(t){const old=s;s=pick(c.higher&&t>1&&older===s?sym(.96)[s]:c.transition[s],r);older=old;}if(c.burst)burst=r()<(burst?.70:.06);clean.push(s-1);noisy.push(pick(burst?sym(.38)[s]:c.emission[s],r)-1);second.push(pick(c.emission[s],r)-1);}return {clean,noisy,second};});}
const summary=[];
for(const [i,c] of cases.entries()){
 const train=make(c,10001+i,64),val=make(c,20001+i,32),test=make(c,30001+i,64),fit=fitSignal(train),selected=selectSignalModel(fit,val);
 const methods={raw:p=>p.noisy,majority:p=>p.noisy.map((x,j)=>{const a=p.noisy.slice(Math.max(0,j-1),j+2);return a.find(v=>a.filter(w=>w===v).length>a.length/2)??x;}),map:p=>decode(p.noisy,fit).path,posterior:p=>posteriorDecode(p.noisy,fit).path,adaptive:p=>posteriorDecode(p.noisy,selected.model).path,causal:p=>{const f=new EdgeFilter(fit);return p.noisy.map(x=>f.push(x).state);},fusion:p=>{const f=new EdgeFilter(fit,{emissions:[fit.emission,c.emission]});return p.noisy.map((x,j)=>f.push([x,p.second[j]]).state);}};
 const result={};for(const [name,fn] of Object.entries(methods)){let n=0,e=0,events=0,missed=0,falseEvents=0;const t=performance.now();for(const p of test){const m=signalMetrics(fn(p),p.clean);n+=m.n;e+=m.errors;events+=m.events.reference;missed+=m.events.missed;falseEvents+=m.events.false;}result[name]={ter:e/n,errors:e,n,eventRecall:1-missed/events,falseEvents,ms:performance.now()-t};}
 const data=test.flatMap(p=>p.clean),frame=encodeFrame(data),raw=encodeFrame(data,{mode:"raw"});assert.deepEqual(decodeFrame(frame),data);assert.deepEqual([...unpackStream(packStream(data))],data);
 summary.push({scenario:c.name,selectedWeight:selected.model.weight,validation:selected.scores,metrics:result,codec:{bytes:frame.length,rawBytes:raw.length,roundTrip:true}});
}
console.log("KIFA_SIGNAL_REPORT "+JSON.stringify({schema:"kifa-signal-suite-v1",train:64,validation:32,test:64,length:192,scenarios:summary,limitations:["Synthetic only; fusion uses known second sensor emission and conditional independence; not hardware/biomedical validation","Event overlap recall, not exact onset/duration","Burst noise violates first-order independent observation assumption"]}));

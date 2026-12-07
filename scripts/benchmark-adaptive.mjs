import {readFileSync,writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {performance} from "node:perf_hooks";
import {createVcorIME,validateModel} from "../src/language.js";
import {evaluateText} from "../src/ime-evaluation.js";
import {fold} from "../src/typing.js";
const [modelPath,heldPath,reportPath]=process.argv.slice(2);
if(!reportPath)throw Error("usage: npm run bench:vcor -- MODEL HELDOUT REPORT");
const bytes=readFileSync(modelPath),model=validateModel(JSON.parse(bytes)),held=JSON.parse(readFileSync(heldPath));
const sha=createHash("sha256").update(bytes).digest("hex");
function corrupt(text,i){const w=text.split(" "),j=w.findIndex((v,k)=>k>0&&v.length>=4);if(j<0)return text;const t=w[j],p=1+i%(t.length-2);switch(i%4){case 0:w[j]=t.slice(0,p)+t[p]+t.slice(p);break;case 1:w[j]=t.slice(0,p)+t.slice(p+1);break;case 2:w[j]=t.slice(0,p)+(t[p]==="x"?"z":"x")+t.slice(p+1);break;case 3:w[j]=t.slice(0,p)+t[p+1]+t[p]+t.slice(p+2);break;}return w.join(" ");}
function score(engine,rows,typo=false){
 const stats=new Map(),durations=[];
 for(const [i,r] of rows.entries()){
  const ref=r.text,clean=fold(ref),input=typo?corrupt(clean,i):clean,start=performance.now(),out=engine.restore(input,{mode:"plain",correct:true});durations.push(performance.now()-start);
  const m=evaluateText(out.text,ref),gold=ref.split(" "),x=input.split(" "),y=out.text.split(" ").map(fold);
  for(const key of ["all",r.source]){
   const a=stats.get(key)??{sentences:0,n:0,e:0,s:0,covered:0,detected:0,actualErrors:0,corrected:0,proposed:0,falseEdits:0,cleanPositions:0};
   a.sentences++;a.n+=m.referenceCount;a.e+=m.errors;a.s+=m.spellingErrors;
   for(let j=0;j<gold.length;j++){const expected=fold(gold[j]),bad=x[j]!==expected,changed=x[j]!==y[j];if(out.tokens[j]?.candidates.includes(gold[j]))a.covered++;if(bad)a.actualErrors++;else a.cleanPositions++;if(changed)a.proposed++;if(bad&&changed)a.detected++;if(bad&&y[j]===expected)a.corrected++;if(!bad&&changed)a.falseEdits++;}
   stats.set(key,a);
  }
 }
 durations.sort((a,b)=>a-b);
 return {p95ms:durations[Math.max(0,Math.ceil(durations.length*.95)-1)]??null,bySource:Object.fromEntries([...stats].map(([k,a])=>[k,{...a,ser:a.e/a.n,foldedSER:a.s/a.n,candidateRecall:a.covered/a.n,detectionPrecision:a.proposed?a.detected/a.proposed:null,detectionRecall:a.actualErrors?a.detected/a.actualErrors:null,correctionRecall:a.actualErrors?a.corrected/a.actualErrors:null,falseEditRate:a.cleanPositions?a.falseEdits/a.cleanPositions:null}]))};
}

// Hyperparameters chosen ONLY from validation; test is an already-published heldout sample (not fresh blind evidence).
const baseline={smoothing:[30,60]};
const configs=[baseline,...[.5,1,2,3].map(observedWeight=>({...baseline,observedWeight})),...[[.5,1],[1,1],[1,1.5],[2,1],[2,1.5],[3,1.5],[1,0],[2,0]].map(([observedWeight,unknownEditPenalty])=>({...baseline,observedWeight,unknownEditPenalty,maxCandidates:32})),...[[1,1.5,7],[2,1.5,8],[1,1.5,5]].map(([observedWeight,unknownEditPenalty,knownEditPenalty])=>({...baseline,observedWeight,unknownEditPenalty,knownEditPenalty,maxCandidates:32,correctKnown:true}))];
const val=[];
for(const options of configs){
 const engine=createVcorIME(model,options);
 const clean=score(engine,held.validation).bySource.all,typo=score(engine,held.validation,true).bySource.all;
 const loss=clean.ser+2*typo.foldedSER+5*Math.max(0,clean.falseEditRate-.005);
 val.push({options,ser:clean.ser,foldedSER:typo.foldedSER,falseEditRate:clean.falseEditRate,loss});
 console.log(JSON.stringify({validation:val.at(-1)}));
}
val.sort((a,b)=>a.loss-b.loss);
const options=val[0].options;
const engine=createVcorIME(model,options);
const clean=score(engine,held.test),typo=score(engine,held.test,true),a=clean.bySource.all,b=typo.bySource.all;
const report={schema:"kifa-adaptive-eval-v1",modelSha256:sha,options,validation:val,test:{clean,typo},targets:{restoreSER:a.ser<.05,syntheticFoldedSER:b.foldedSER<.02,falseEditRate:a.falseEditRate<=.005},limitations:["Previously published test sample; not independent blind test","Synthetic errors; no human GOLD","Candidate scores derived only from existing train count model"]};
writeFileSync(reportPath,JSON.stringify(report,null,2)+"\n");console.log(JSON.stringify({selected:options,clean:a,typo:b,targets:report.targets}));

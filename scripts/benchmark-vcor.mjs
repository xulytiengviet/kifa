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
const validation=[];for(const smoothing of [[2,3],[10,20],[30,60]])validation.push({smoothing,ser:score(createVcorIME(model,{smoothing}),held.validation).bySource.all.ser});
validation.sort((a,b)=>a.ser-b.ser);const smoothing=validation[0].smoothing;
const bigram=createVcorIME(model,{contextual:false,smoothing}),trigram=createVcorIME(model,{smoothing});
const test={bigram:score(bigram,held.test),trigram:score(trigram,held.test),syntheticTypo:score(trigram,held.test,true)};
const a=test.trigram.bySource.all,b=test.syntheticTypo.bySource.all;
const report={schema:"kifa-vcor-eval-v1",modelSha256:sha,dataset:model.dataset,version:model.version,revision:model.revision,manifestSha256:model.manifestSha256,training:model.training,modelBytes:bytes.length,vocabulary:model.words.length-1,bigrams:model.bigrams.length,trigrams:model.trigrams.length,validation,smoothing,test,limitations:["Deterministic per-source sample of 5–40 syllable letter-only spans from held-out documents; not full test or human GOLD.","Synthetic edits are not real typing errors. Domain bias remains.","Not Stable certification."],targets:{restoreSER:a.ser<.05,syntheticFoldedSER:b.foldedSER<.02,candidateRecall:a.candidateRecall>=.99}};
writeFileSync(reportPath,JSON.stringify(report,null,2)+"\n");console.log(JSON.stringify({modelSha256:sha,training:model.training,vocabulary:report.vocabulary,modelBytes:report.modelBytes,smoothing,test:{bigram:test.bigram.bySource.all,trigram:a,syntheticTypo:b},targets:report.targets}));

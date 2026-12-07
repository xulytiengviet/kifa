// Strict quality gate for promotion, independent of RC publication.
import {readFileSync} from "node:fs";import {createHash} from "node:crypto";
const modelPath=process.argv[2]??"models/vcorplus.json",reportPath=process.argv[3]??"models/vcorplus-report.json";
const bytes=readFileSync(modelPath),r=JSON.parse(readFileSync(reportPath,"utf8")),sha=createHash("sha256").update(bytes).digest("hex");
if(r.modelSha256!==sha)throw Error("report/model digest mismatch");
const a=r.test?.trigram?.bySource?.all??r.test?.clean?.bySource?.all,b=r.test?.syntheticTypo?.bySource?.all??r.test?.typo?.bySource?.all;
const checks=[["restore SER <5%",a?.ser,.05],["synthetic folded SER <2%",b?.foldedSER,.02]];
let pass=true;for(const [label,value,threshold] of checks){const ok=Number.isFinite(value)&&value>=0&&value<threshold;console.log(label+": "+(Number.isFinite(value)?(100*value).toFixed(2)+"%":"missing")+" — "+(ok?"PASS":"FAIL"));pass&&=ok;}
if(!pass)process.exitCode=1;

// Trusted third-party evidence is mandatory; no percentage is inferred from CI.
import {readFileSync} from "node:fs";import {createHash} from "node:crypto";import {execFileSync} from "node:child_process";
const file=process.argv[2],digest=process.env.KIFA_APPROVED_READINESS_SHA256;if(!file||!/^[a-f0-9]{64}$/.test(digest??""))throw Error("Stable blocked: missing independently approved readiness report/digest");
const bytes=readFileSync(file);if(createHash("sha256").update(bytes).digest("hex")!==digest)throw Error("readiness digest mismatch");
const r=JSON.parse(bytes),commit=execFileSync("git",["rev-parse","HEAD"],{encoding:"utf8"}).trim();
if(r.schema!=="kifa-readiness-v1"||r.commit!==commit||typeof r.assessor!=="string"||!r.assessor.trim())throw Error("readiness identity");
const weights={math:20,benchmark:20,reliability:15,performance:10,security:10,interop:10,sdk:10,governance:5};let score=0;
for(const [k,max] of Object.entries(weights)){const x=r.criteria?.[k];if(!x||!Number.isFinite(x.points)||x.points<0||x.points>max||typeof x.evidence!=="string"||!x.evidence.trim())throw Error("missing criterion "+k);score+=x.points;}
const required=["independent-benchmark","field-validation","native-interop","hardware-profile","security-review","license-review","fuzz-million","coverage-95","api-compatibility","build-provenance"];
for(const k of required){const x=r.gates?.[k];if(x?.status!=="pass"||typeof x.evidence!=="string"||!x.evidence.trim())throw Error("mandatory gate "+k);}
if(score<90)throw Error("readiness below 90/100");console.log("Approved readiness evidence verified:",score,"/100; authenticity of assessor and evidence must be independently reviewed.");

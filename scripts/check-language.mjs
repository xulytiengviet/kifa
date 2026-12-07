import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {mkdtempSync,readFileSync,writeFileSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
const root=fileURLToPath(new URL("../",import.meta.url)),dir=mkdtempSync(join(tmpdir(),"kifa-language-"));
function run(cmd,args,cwd){const r=spawnSync(cmd,args,{cwd,encoding:"utf8"});if(r.error)throw r.error;assert.equal(r.status,0,r.stderr||r.stdout);return r.stdout;}
function npm(args,cwd){const cli=process.env.npm_execpath;if(!cli)throw Error("Invoke with npm run test:language-package");return run(process.execPath,[cli,...args],cwd);}
try{
 const [packed]=JSON.parse(npm(["pack","--offline","--ignore-scripts","--json","--pack-destination",dir],root));
 const paths=packed.files.map(f=>f.path);
 for(const path of ["LICENSE","NOTICE","src/language.js","src/language.d.ts","vendor/cvnss4-converter.js"])assert(paths.includes(path),path);
 assert(!paths.some(p=>p.startsWith("models/")||p.startsWith(".vcor-upstream/")),"dataset/model leak into package");
 writeFileSync(join(dir,"package.json"),JSON.stringify({name:"kifa-language-consumer",private:true,type:"module"}));
 npm(["install","--offline","--ignore-scripts","--no-audit","--no-fund","--package-lock=false","./"+packed.filename],dir);
 const manifest=JSON.parse(readFileSync(join(dir,"node_modules",packed.name,"package.json"),"utf8"));
 assert.equal(manifest.private,true);assert.deepEqual(Object.keys(manifest.dependencies??{}),[]);
 writeFileSync(join(dir,"consumer.mjs"),[
 'import assert from "node:assert/strict";',
 'import {solveSequence} from "kifa-tdvnh/general";',
 'import {universalEncode,universalDecode} from "kifa-tdvnh/universal";',
 'import {hmmPredictor} from "kifa-tdvnh/predictive";',
 'import {KnowledgeStore} from "kifa-tdvnh/knowledge";',
 'const store=new KnowledgeStore();await store.publish([{name:"hmm",bytes:hmmPredictor()}]);const raw=new Uint8Array([1,2,3]);assert.deepEqual(await universalDecode(await universalEncode(raw,{models:[store.read("hmm")]}),{models:[store.read("hmm")]}),raw);',
 'assert.deepEqual(solveSequence({initial:[1],transition:[[1]],emission:[[1]]},[0]).states,[0]);',
 'import {KiFa,VCOR_REVISION,VCOR_MANIFEST,readVerifiedModel} from "kifa-tdvnh/language";',
 'import {createHash} from "node:crypto";',
 'const m={schema:"kifa-ngram-v1",dataset:"Vcorplus-20M",version:"1.0.0",revision:VCOR_REVISION,manifestSha256:VCOR_MANIFEST,words:[["",0],["tôi",9],["yêu",9]],bigrams:[[0,1,9],[1,2,9]],trigrams:[[0,0,1,9],[0,1,2,9]]};',
 'const bytes=new TextEncoder().encode(JSON.stringify(m)),sha=createHash("sha256").update(bytes).digest("hex");',
 'const k=new KiFa({model:await readVerifiedModel(bytes,sha)});',
 'assert.equal(k.process("toi yeu API_v2").text,"tôi yêu API_v2");',
 'assert.equal(k.evaluate("tôi","tôi").ser,0);',
 'assert.equal(k.predict("toi")[0].word,"yêu");',
 'assert.equal(k.explain("toi").model,"Vcorplus-20M/1.0.0");'
 ].join("\n"));
 run(process.execPath,["consumer.mjs"],dir);
 if(process.argv.includes("--types")){
  writeFileSync(join(dir,"consumer.mts"),'import {KiFa,type Result,type Model} from "kifa-tdvnh/language";\ndeclare const model:Model;\nconst k=new KiFa({model,smoothing:[2,3]});\nconst r:Result=k.process("toi",{mode:"plain",correct:true});\nconsole.log(r.text);\nimport {universalEncode,universalDecode} from "kifa-tdvnh/universal";\nimport {trainNeural} from "kifa-tdvnh/neural";\nimport {KnowledgeStore} from "kifa-tdvnh/knowledge";\nconst s=new KnowledgeStore();const m=trainNeural([[0,1,-1]]);const p=universalEncode(m,{models:[m]});p.then(f=>universalDecode(f,{models:[m]}));\nconsole.log(s.head);\n');
  const args=["--strict","--noEmit","--module","nodenext","--target","es2022","consumer.mts"];
  if(process.env.KIFA_TSC)run(process.execPath,[process.env.KIFA_TSC,...args],dir);else run("tsc",args,dir);
 }
 console.log("Language SDK tarball passed: local offline install, ESM model load, integrity, protected spans, predictions, exports"+(process.argv.includes("--types")?", TypeScript":"")+".");
}finally{rmSync(dir,{recursive:true,force:true});}

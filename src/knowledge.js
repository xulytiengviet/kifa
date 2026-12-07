// Content-addressed immutable memory store; no filesystem/network side effects.
import {sha256,hexDigest,equalBytes} from "./predictive.js";
const CHUNK=4096,MAXTOTAL=16777216,MAXOBJECTS=16384,MAXMANIFEST=524288,te=new TextEncoder(),td=new TextDecoder("utf-8",{fatal:true});
const hash=async b=>hexDigest(await sha256(b)),validId=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
const validName=x=>typeof x==="string"&&/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,95}$/.test(x)&&x!=="."&&x!=="..";
const bytes=(b,max)=>{if(!(b instanceof Uint8Array)||b.length>max)throw RangeError("knowledge byte budget");return Uint8Array.from(b);};
function parse(raw){
 const r=JSON.parse(td.decode(raw));if(!r||r.schema!=="KKS1"||!Number.isSafeInteger(r.version)||r.version<0||r.version>0xffffffff||(r.version===0?r.parent!==null:!validId(r.parent))||!Array.isArray(r.files)||r.files.length>128)throw Error("manifest schema");
 let last="",total=0;const files=[];
 for(const f of r.files){if(!Array.isArray(f)||f.length!==3)throw Error("file entry");const [name,size,ids]=f;
 if(!validName(name)||name<=last||!Number.isSafeInteger(size)||size<0||size>MAXTOTAL||!Array.isArray(ids)||ids.length!==Math.ceil(size/CHUNK)||ids.some(x=>!validId(x))||(total+=size)>MAXTOTAL)throw Error("file bounds/order");last=name;files.push([name,size,ids]);}
 const canonical=te.encode(JSON.stringify({schema:"KKS1",version:r.version,parent:r.parent,files}));if(!equalBytes(canonical,raw))throw Error("noncanonical manifest");return {version:r.version,parent:r.parent,files};
}
function refs(r){return new Set(r.files.flatMap(f=>f[2]));}
export class KnowledgeStore{
 #objects=new Map();#head=null;#manifest=null;#size=0;#max;
 constructor({maxBytes=32*1024*1024}={}){if(!Number.isSafeInteger(maxBytes)||maxBytes<CHUNK||maxBytes>64*1024*1024)throw RangeError("store budget");this.#max=maxBytes;}
 get head(){return this.#head;}
 get version(){return this.#manifest===null?null:this.#manifest.parsed.version;}
 get stats(){return {objects:this.#objects.size,bytes:this.#size,head:this.#head,version:this.version};}
 manifest(){return this.#manifest?.raw.slice()??null;}
 missing(manifest){const r=parse(bytes(manifest,MAXMANIFEST));return [...refs(r)].filter(id=>!this.#objects.has(id)).sort();}
 exportObjects(ids){if(!Array.isArray(ids)||ids.length>MAXOBJECTS||ids.some(x=>!validId(x)))throw Error("object request");return ids.map(id=>{const b=this.#objects.get(id);if(!b)throw Error("missing object");return {id,bytes:b.slice()};});}
 async publish(files,{expectedHead=this.#head}={}){
  if(expectedHead!==this.#head||!Array.isArray(files)||files.length>128)throw Error("snapshot conflict/options");
  let total=0;const input=files.map(f=>{if(!validName(f?.name))throw Error("file name");const b=bytes(f.bytes,MAXTOTAL);if((total+=b.length)>MAXTOTAL)throw RangeError("snapshot budget");return {name:f.name,bytes:b};}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0);
  if(input.some((x,i)=>i&&x.name===input[i-1].name))throw Error("duplicate name");
  const objects=new Map(),entries=[];for(const f of input){const ids=[];for(let i=0;i<f.bytes.length;i+=CHUNK){const b=f.bytes.slice(i,i+CHUNK),id=await hash(b);ids.push(id);objects.set(id,{id,bytes:b});}entries.push([f.name,f.bytes.length,ids]);}
  const raw=te.encode(JSON.stringify({schema:"KKS1",version:this.#manifest?this.#manifest.parsed.version+1:0,parent:expectedHead,files:entries}));
  return this.importSnapshot(raw,[...objects.values()],{expectedHead});
 }
 async importSnapshot(manifest,objects,{expectedHead=this.#head,expectedId}={}){
  if(expectedHead!==this.#head||!Array.isArray(objects)||objects.length>MAXOBJECTS)throw Error("snapshot conflict/options");
  const raw=bytes(manifest,MAXMANIFEST),r=parse(raw),wanted=refs(r),version=this.#manifest?this.#manifest.parsed.version+1:0;
  if(r.parent!==expectedHead||r.version!==version)throw Error("snapshot parent/version mismatch");
  // Snapshot all supplied buffers before await; no untrusted mutation after digest.
  const supplied=new Map();for(const obj of objects){if(!validId(obj?.id)||!wanted.has(obj.id)||supplied.has(obj.id))throw Error("unexpected/duplicate object");supplied.set(obj.id,bytes(obj.bytes,CHUNK));}
  for(const [id,b] of supplied)if(await hash(b)!==id)throw Error("object digest mismatch");
  for(const [,size,ids] of r.files)for(const [i,id] of ids.entries()){const b=supplied.get(id)??this.#objects.get(id);if(!b||b.length!==Math.min(CHUNK,size-i*CHUNK))throw Error("missing or wrong-size chunk");}
  const id=await hash(raw);if(expectedId!==undefined&&(!validId(expectedId)||id!==expectedId))throw Error("manifest digest mismatch");
  if(this.#head!==expectedHead)throw Error("concurrent snapshot conflict");
  let extra=0,count=0;for(const [k,b] of supplied)if(!this.#objects.has(k)){extra+=b.length;count++;}
  if(this.#size+extra>this.#max||this.#objects.size+count>MAXOBJECTS)throw RangeError("store capacity");
  for(const [k,b] of supplied)if(!this.#objects.has(k))this.#objects.set(k,b);this.#size+=extra;this.#head=id;this.#manifest={raw,parsed:r};return {id,manifest:raw.slice(),addedBytes:extra,addedObjects:count};
 }
 read(name){if(!validName(name))throw Error("file name");const f=this.#manifest?.parsed.files.find(x=>x[0]===name);if(!f)throw Error("missing file");const out=new Uint8Array(f[1]);f[2].forEach((id,i)=>out.set(this.#objects.get(id),i*CHUNK));return out;}
}
export const KNOWLEDGE_LIMITS=Object.freeze({chunkBytes:CHUNK,maxSnapshotBytes:MAXTOTAL,maxObjects:MAXOBJECTS,maxManifestBytes:MAXMANIFEST});

// KiFa reconstruction: exact bytes only. Shared dictionary and finite recipes.
import {encodeFrame,decodeFrame} from "../packages/codec/index.js";
const MAX=262144, HEADER=73, ALPHABET="abcdefghijklmnopqrstuvwxyz ";
const te=new TextEncoder(),td=new TextDecoder("utf-8",{fatal:true,ignoreBOM:true});
const bytes=x=>{if(!(x instanceof Uint8Array))throw new TypeError("expected Uint8Array");return x;};
const eq=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]);
const hex=a=>Array.from(a,b=>b.toString(16).padStart(2,"0")).join("");
const digest=async a=>new Uint8Array(await crypto.subtle.digest("SHA-256",a));
const key=a=>hex(a);
const u16=n=>[n>>>8,n&255];
const v16=(a,i)=>a[i]*256+a[i+1];
const bounded=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
const magic=(a,s)=>a.length>=4&&a[0]===s.charCodeAt(0)&&a[1]===s.charCodeAt(1)&&a[2]===s.charCodeAt(2)&&a[3]===s.charCodeAt(3);
const trits=s=>Array.from(s).flatMap(c=>{const n=ALPHABET.indexOf(c);if(n<0)throw Error("not Base27");return [Math.floor(n/9)-1,Math.floor(n/3)%3-1,n%3-1];});
const symbols=a=>{if(a.length%3)throw Error("Base27 triples");let s="";for(let i=0;i<a.length;i+=3)s+=ALPHABET[(a[i]+1)*9+(a[i+1]+1)*3+a[i+2]+1];return s;};
const b27encode=s=>encodeFrame(trits(s),{maxTrits:MAX*3,maxFrameBytes:MAX});
const b27decode=a=>symbols(decodeFrame(a,{maxTrits:MAX*3,maxFrameBytes:MAX}));
// Dictionary contains fixed-size blocks; no implicit storage of the target.
export function trainDictionary(samples,{blockSize=64,maxEntries=512}={}){
 if(!bounded(blockSize,8,256)||!bounded(maxEntries,1,4096)||!Array.isArray(samples)||samples.length>4096)throw RangeError("dictionary options");
 let total=0;const counts=new Map();for(const sample of samples){bytes(sample);total+=sample.length;if(total>8*1024*1024)throw RangeError("training budget");for(let i=0;i+blockSize<=sample.length;i+=blockSize){const b=sample.slice(i,i+blockSize),k=key(b),old=counts.get(k);if(old)old.n++;else counts.set(k,{b,n:1});}}
 const entries=[...counts].sort((a,b)=>b[1].n-a[1].n||(a[0]<b[0]?-1:a[0]>b[0]?1:0)).slice(0,maxEntries).map(x=>x[1].b);
 const out=new Uint8Array(8+entries.length*blockSize);out.set(te.encode("KRD1"));out.set(u16(blockSize),4);out.set(u16(entries.length),6);entries.forEach((e,i)=>out.set(e,8+i*blockSize));return out;
}
function dictionary(raw){bytes(raw);if(raw.length>8+4096*256)throw Error("dictionary byte budget");if(raw.length<8||!magic(raw,"KRD1"))throw Error("dictionary format");const size=v16(raw,4),n=v16(raw,6);if(!bounded(size,8,256)||!bounded(n,0,4096)||raw.length!==8+size*n)throw Error("dictionary bounds");const entries=Array.from({length:n},(_,i)=>raw.slice(8+i*size,8+(i+1)*size));const exact=new Map(),buckets=new Map();for(const [i,b] of entries.entries()){const k=key(b);if(exact.has(k))throw Error("duplicate dictionary entry");exact.set(k,i);const r=buckets.get(b[0])??[];if(r.length<16)r.push(i);buckets.set(b[0],r);}return {size,entries,exact,buckets};}
function recipe(input,d){
 const out=[];let literal=[];const flush=()=>{if(literal.length){out.push(0,...u16(literal.length),...literal);literal=[];}};
 for(let i=0;i<input.length;i+=d.size){const b=input.subarray(i,i+d.size);let id=b.length===d.size?d.exact.get(key(b)):undefined;
 if(id!==undefined){flush();out.push(1,...u16(id));continue;}
 let best=null;if(b.length===d.size){for(const id of d.buckets.get(b[0])??[]){const base=d.entries[id],patch=[];for(let j=0;j<b.length;j++)if(b[j]!==base[j])patch.push(j,b[j]);if(patch.length&&4+patch.length<3+b.length&&(!best||patch.length<best.patch.length))best={id,patch};}}
 if(best&&4+best.patch.length< b.length){flush();out.push(2,...u16(best.id),best.patch.length/2,...best.patch);}
 else {if(literal.length+b.length>65535)flush();literal.push(...b);}
 }flush();return Uint8Array.from(out);
}
function expand(payload,d,n){const out=new Uint8Array(n);let i=0,p=0;const need=k=>{if(i+k>payload.length)throw Error("truncated recipe");};const write=b=>{if(p+b.length>n)throw Error("output budget");out.set(b,p);p+=b.length;};
 while(i<payload.length){const op=payload[i++];need(2);const x=v16(payload,i);i+=2;if(op===0){if(!x)throw Error("zero literal");need(x);write(payload.subarray(i,i+x));i+=x;}else if(op===1||op===2){if(x>=d.entries.length)throw Error("invalid reference");const b=d.entries[x].slice();if(op===2){need(1);const k=payload[i++];if(!k||k>d.size)throw Error("patch count");need(k*2);let last=-1;for(let j=0;j<k;j++){const off=payload[i++],v=payload[i++];if(off<=last||off>=b.length||b[off]===v)throw Error("patch offset/value");b[off]=v;last=off;}}write(b);}else throw Error("unknown opcode");}
 if(p!==n)throw Error("output length");return out;
}
function periodic(a){if(a.length<2)return null;for(let p=1;p<=Math.min(64,a.length-1);p++){let ok=true;for(let i=p;i<a.length;i++)if(a[i]!==a[i%p]){ok=false;break;}if(ok)return a.slice(0,p);}return null;}
function adapterId(adapter){if(!adapter||typeof adapter.encode!=="function"||typeof adapter.decode!=="function"||!/^[a-f0-9]{64}$/.test(adapter.id))throw Error("trusted converter adapter required");return Uint8Array.from(adapter.id.match(/../g),s=>parseInt(s,16));}
export function cvnssAdapter(converter,id){if(!converter||converter.VERSION!=="5.0.0-audit-safe")throw Error("converter version");const a={id,encode:s=>converter.fromCqn(s).cvss,decode:s=>converter.fromCvss(s).cqn};adapterId(a);return Object.freeze(a);}
function cvnssResidual(text,adapter){
 if(!/^\p{Ll}+(?: \p{Ll}+)*$/u.test(text))return null;
 const words=text.split(" "),codes=[],patch=[];let size=8;
 if(words.length>65535)return null;
 const cache=new Map();
 for(const [i,w] of words.entries()){
  let r=cache.get(w);if(!r){const c=adapter.encode(w);if(typeof c!=="string"||!/^[a-z]+$/.test(c)||c.length>256)return null;r={c,fix:adapter.decode(c)!==w};cache.set(w,r);}
  codes.push(r.c);if(r.fix){const raw=te.encode(w);if(raw.length>65535)return null;patch.push({i,raw});size+=4+raw.length;if(size>MAX)return null;}
 }
 const code=codes.join(" ");if(code.length>MAX)return null;const payload=b27encode(code);if(size+payload.length>MAX)return null;
 const out=new Uint8Array(size+payload.length),v=new DataView(out.buffer);v.setUint32(0,payload.length);v.setUint32(4,patch.length);out.set(payload,8);let p=8+payload.length;
 for(const {i,raw} of patch){v.setUint16(p,i);v.setUint16(p+2,raw.length);out.set(raw,p+4);p+=4+raw.length;}return out;
}
function residualDecode(p,adapter,n){
 if(p.length<8)throw Error("residual header");const v=new DataView(p.buffer,p.byteOffset,p.byteLength),len=v.getUint32(0),count=v.getUint32(4);
 if(len>p.length-8||count>65535||count*5>p.length-8-len)throw Error("residual bounds");
 const words=b27decode(p.subarray(8,8+len)).split(" ");if(words.length>65535||words.some(w=>!w||w.length>256))throw Error("residual words");
 const cache=new Map();let total=words.length-1;for(let i=0;i<words.length;i++){const c=words[i];let w=cache.get(c);if(w===undefined){w=adapter.decode(c);if(typeof w!=="string"||!/^\p{Ll}+$/u.test(w))throw Error("converter token");cache.set(c,w);}words[i]=w;total+=te.encode(w).length;if(total>4*MAX)throw Error("residual intermediate budget");}
 let j=8+len,last=-1;for(let k=0;k<count;k++){if(j+4>p.length)throw Error("residual truncated");const i=v.getUint16(j),l=v.getUint16(j+2);j+=4;if(i<=last||i>=words.length||!l||j+l>p.length)throw Error("residual index");const w=td.decode(p.subarray(j,j+l));if(!/^\p{Ll}+$/u.test(w)||w===words[i])throw Error("residual token");words[i]=w;last=i;j+=l;}
 if(j!==p.length)throw Error("residual trailing bytes");const out=te.encode(words.join(" "));if(out.length!==n)throw Error("residual length");return out;
}
// Caller supplies and authenticates dictionary/adapter; SHA checks integrity, not authenticity.
export async function reconstructEncode(input,{shared,adapter}={}){
 input=bytes(input);if(input.length>MAX)throw RangeError("input budget");input=Uint8Array.from(input);let mode=0,payload=input,side=new Uint8Array(32);
 const choose=(m,p,id=new Uint8Array(32))=>{if(p.length<payload.length){mode=m;payload=p;side=id;}};
 if(shared!==undefined){const raw=bytes(shared);if(raw.length>8+4096*256)throw Error("dictionary byte budget");const snapshot=Uint8Array.from(raw),d=dictionary(snapshot);choose(1,recipe(input,d),await digest(snapshot));}
 const per=periodic(input);if(per)choose(2,per);
 try{const s=td.decode(input);if(eq(te.encode(s),input)&&/^[a-z ]+$/.test(s)){choose(3,b27encode(s));}
 if(adapter){const id=adapterId(adapter),c=adapter.encode(s);if(typeof c==="string"&&c.length<=MAX&&/^[a-z ]+$/.test(c)&&adapter.decode(c)===s&&eq(te.encode(s),input))choose(4,b27encode(c),id);const r=cvnssResidual(s,adapter);if(r)choose(5,r,id);}}
 catch(e){if(adapter)adapterId(adapter);/* invalid UTF8 or non-reversible text: retain exact bytes */}
 const frame=new Uint8Array(HEADER+payload.length);frame.set(te.encode("KRF1"));frame[4]=mode;new DataView(frame.buffer).setUint32(5,input.length);frame.set(side,9);frame.set(await digest(input),41);frame.set(payload,HEADER);return frame;
}
export async function reconstructDecode(frame,{shared,adapter}={}){
 bytes(frame);if(frame.length<HEADER||frame.length>HEADER+MAX||!magic(frame,"KRF1"))throw Error("frame bounds");frame=Uint8Array.from(frame);const n=new DataView(frame.buffer).getUint32(5),mode=frame[4],side=frame.subarray(9,41),p=frame.subarray(HEADER);if(n>MAX)throw Error("output budget");let out;
 if(mode!==1&&mode!==4&&mode!==5&&side.some(Boolean))throw Error("unexpected side information");
 if(mode===0)out=p.slice();else if(mode===1){const raw=bytes(shared);if(raw.length>8+4096*256)throw Error("dictionary byte budget");const snapshot=Uint8Array.from(raw);const d=dictionary(snapshot);if(!eq(await digest(snapshot),side))throw Error("dictionary digest mismatch");out=expand(p,d,n);}
 else if(mode===2){if(!p.length||p.length>64||p.length>=n)throw Error("period bounds");out=Uint8Array.from({length:n},(_,i)=>p[i%p.length]);}
 else if(mode===3||mode===4){const s=b27decode(p);if(mode===4){if(!eq(adapterId(adapter),side))throw Error("converter digest mismatch");out=te.encode(adapter.decode(s));}else out=te.encode(s);}
 else if(mode===5){if(!eq(adapterId(adapter),side))throw Error("converter digest mismatch");out=residualDecode(p,adapter,n);}
 else throw Error("unknown mode");if(out.length!==n||!eq(await digest(out),frame.subarray(41,73)))throw Error("reconstruction digest/length mismatch");return out;
}
export const RECONSTRUCTION_LIMITS=Object.freeze({maxInputBytes:MAX,headerBytes:HEADER,maxDictionaryEntries:4096});

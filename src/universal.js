// Unified exact-byte selection; legacy KRF1 remains a readable standalone format.
import {reconstructEncode,reconstructDecode} from "./reconstruction.js";
import {predictiveEncode,predictiveDecode,sha256,hexDigest,equalBytes,PREDICTIVE_LIMIT,predictor} from "./predictive.js";
const MAX=262144,H=41,ALPHABET="abcdefghijklmnopqrstuvwxyz ",te=new TextEncoder();
const magic=(a,s)=>a.length>=4&&String.fromCharCode(...a.subarray(0,4))===s;
function checkModels(models){if(!Array.isArray(models)||models.length>4)throw RangeError("model count");return models.map(m=>{if(!(m instanceof Uint8Array)||m.length>4096)throw RangeError("model bytes");const copy=Uint8Array.from(m);predictor(copy);return copy;});}
function symbols(input,kind){
 const w=kind===1?3:6;if(input.length*w>PREDICTIVE_LIMIT)return null;const a=new Int8Array(input.length*w);
 for(let i=0;i<input.length;i++){let x=kind===1?ALPHABET.indexOf(String.fromCharCode(input[i])):input[i];if(x<0)return null;for(let j=w-1;j>=0;j--){a[i*w+j]=x%3-1;x=Math.floor(x/3);}}return a;
}
export function bytesToPredictiveTrits(input,{base27=false}={}){if(!(input instanceof Uint8Array))throw TypeError("bytes");const a=symbols(input,base27?1:0);if(!a)throw RangeError("symbol budget or alphabet");return a;}
function unsymbols(a,kind,n){const w=kind===1?3:6;if(a.length!==n*w)throw Error("universal digit count");const out=new Uint8Array(n);for(let i=0;i<n;i++){let x=0;for(let j=0;j<w;j++)x=x*3+a[i*w+j]+1;if(kind===1){if(x>=27)throw Error("Base27 digit");out[i]=ALPHABET.charCodeAt(x);}else{if(x>255)throw Error("byte digit");out[i]=x;}}return out;}
export async function universalEncode(input,{models=[],shared,adapter}={}){
 if(!(input instanceof Uint8Array)||input.length>MAX)throw RangeError("universal input");const x=Uint8Array.from(input),ms=checkModels(models);let best=await reconstructEncode(x,{shared,adapter});
 const d=await sha256(x);for(const kind of [1,0]){const a=symbols(x,kind);if(!a)continue;for(const model of ms){const p=await predictiveEncode(a,model);if(H+p.length>=best.length)continue;const f=new Uint8Array(H+p.length);f.set(te.encode("KUF1"));f[4]=kind;new DataView(f.buffer).setUint32(5,x.length);f.set(d,9);f.set(p,H);best=f;}}
 return best;
}
export async function universalDecode(input,{models=[],shared,adapter}={}){
 if(!(input instanceof Uint8Array)||input.length>MAX+1048576)throw RangeError("universal frame");const f=Uint8Array.from(input);if(magic(f,"KRF1"))return reconstructDecode(f,{shared,adapter});if(f.length<H+85||!magic(f,"KUF1")||f[4]>1)throw Error("universal format");
 const n=new DataView(f.buffer).getUint32(5),kind=f[4],w=kind===1?3:6,p=f.subarray(H);if(n>MAX||n*w>PREDICTIVE_LIMIT||!magic(p,"KRP1")||new DataView(p.buffer,p.byteOffset,p.byteLength).getUint32(4)!==n*w)throw Error("universal count");
 let model;for(const m of checkModels(models))if(equalBytes(await sha256(m),p.subarray(8,40))){model=m;break;}if(!model)throw Error("missing predictive model");
 const out=unsymbols(await predictiveDecode(p,model),kind,n);if(!equalBytes(await sha256(out),f.subarray(9,41)))throw Error("universal output digest");return out;
}
export function knowledgeOptions(store,{modelNames=[],dictionaryName,expectedHead,adapter}={}){
 if(!store||typeof store.read!=="function"||!Array.isArray(modelNames)||modelNames.length>4||typeof expectedHead!=="string"||store.head!==expectedHead)throw Error("knowledge root mismatch");
 return {models:modelNames.map(n=>store.read(n)),shared:dictionaryName===undefined?undefined:store.read(dictionaryName),adapter};
}

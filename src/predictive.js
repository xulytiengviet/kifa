// KRP1: deterministic prediction + modulo-three residual + KTF1.
import {encodeFrame,decodeFrame} from "../packages/codec/index.js";
import {neuralPredictor} from "./neural.js";
export const PREDICTIVE_LIMIT=262144;
const H=72,S=1024;
const te=new TextEncoder();
export const sha256=async x=>new Uint8Array(await crypto.subtle.digest("SHA-256",x));
export const hexDigest=x=>Array.from(x,v=>v.toString(16).padStart(2,"0")).join("");
export const equalBytes=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]);
const magic=(a,s)=>a.length>=4&&s===String.fromCharCode(...a.subarray(0,4));
const best=a=>{let j=0;for(let i=1;i<a.length;i++)if(a[i]>a[j])j=i;return j;};
export function digits(input,max=PREDICTIVE_LIMIT){
 if((!Array.isArray(input)&&!(input instanceof Int8Array))||input.length>max)throw RangeError("trit budget");
 const a=new Uint8Array(input.length);for(let i=0;i<input.length;i++){const x=input[i];if(x!==-1&&x!==0&&x!==1)throw RangeError("trit");a[i]=x+1;}return a;
}
function context(a,b){return b<0?0:a<0?1+b:4+3*a+b;}
export function trainPredictor(samples){
 if(!Array.isArray(samples)||samples.length>4096)throw RangeError("training samples");
 const c=Array.from({length:13},()=>[0,0,0]),global=[0,0,0];let n=0;
 for(const x of samples){const d=digits(x);n+=d.length;if(n>2097152)throw RangeError("training budget");let a=-1,b=-1;for(const v of d){c[context(a,b)][v]++;global[v]++;a=b;b=v;}}
 if(!n)throw RangeError("empty training");
 const out=new Uint8Array(18);out.set(te.encode("KPM1"));out[4]=0;for(let i=0;i<13;i++)out[5+i]=c[i].some(Boolean)?best(c[i]):best(global);return out;
}
// Integer HMM parameters: positive rows of total 1024, no floating point.
export function hmmPredictor({initial=[342,341,341],transition=[[870,77,77],[77,870,77],[77,77,870]],emission=[[900,62,62],[62,900,62],[62,62,900]]}={}){
 const rows=[initial,...transition,...emission];if(transition.length!==3||emission.length!==3||rows.some(r=>!Array.isArray(r)||r.length!==3||r.some(x=>!Number.isInteger(x)||x<1||x>S)||r.reduce((a,b)=>a+b,0)!==S))throw RangeError("HMM integer rows");
 const out=new Uint8Array(47);out.set(te.encode("KPM1"));out[4]=1;const v=new DataView(out.buffer);rows.flat().forEach((x,i)=>v.setUint16(5+2*i,x));return out;
}
export function predictor(model){
 if(!(model instanceof Uint8Array)||model.length<5||model.length>4096||!magic(model,"KPM1"))throw RangeError("predictor model");
 const m=Uint8Array.from(model);let a=-1,b=-1;
 if(m[4]===0){if(m.length!==18||m.subarray(5).some(x=>x>2))throw RangeError("ngram model");return {predict:()=>m[5+context(a,b)],observe:v=>{a=b;b=v;}};}
 if(m[4]===1){if(m.length!==47)throw RangeError("HMM model length");const v=new DataView(m.buffer),rows=Array.from({length:7},(_,i)=>Array.from({length:3},(_,j)=>v.getUint16(5+2*(i*3+j))));if(rows.some(r=>r.some(x=>x<1||x>S)||r.reduce((a,b)=>a+b,0)!==S))throw RangeError("HMM rows");
 let prior=rows[0].slice();const scale=x=>{const sum=x.reduce((a,b)=>a+b,0),p=x.map(v=>Math.floor(v*S/sum));p[best(x)]+=S-p.reduce((a,b)=>a+b,0);return p;};
 return {predict:()=>best([0,1,2].map(j=>prior.reduce((s,p,i)=>s+p*rows[4+i][j],0))),observe:v=>{const post=scale(prior.map((p,i)=>p*rows[4+i][v]));prior=scale([0,1,2].map(j=>post.reduce((s,p,i)=>s+p*rows[1+i][j],0)));}};
 }
 if(m[4]===2)return neuralPredictor(m);
 throw RangeError("unknown predictor type");
}
export async function predictiveEncode(input,model){
 const d=digits(input);if(!(model instanceof Uint8Array)||model.length>4096)throw RangeError("model budget");const m=Uint8Array.from(model),p=predictor(m),r=new Int8Array(d.length);
 for(let i=0;i<d.length;i++){r[i]=(d[i]-p.predict()+3)%3-1;p.observe(d[i]);}
 const payload=encodeFrame(r),out=new Uint8Array(H+payload.length);out.set(te.encode("KRP1"));new DataView(out.buffer).setUint32(4,d.length);out.set(await sha256(m),8);out.set(await sha256(d),40);out.set(payload,H);return out;
}
export async function predictiveDecode(input,model){
 if(!(input instanceof Uint8Array)||input.length<H+13||input.length>H+1048576||!magic(input,"KRP1")||!(model instanceof Uint8Array)||model.length>4096)throw RangeError("predictive frame bounds");const f=Uint8Array.from(input),m=Uint8Array.from(model),n=new DataView(f.buffer).getUint32(4);
 if(n>PREDICTIVE_LIMIT)throw RangeError("predictive output budget");const p=predictor(m);if(!equalBytes(await sha256(m),f.subarray(8,40)))throw Error("predictor digest mismatch");
 const r=decodeFrame(f.subarray(H),{maxTrits:n||1,maxFrameBytes:1048576});if(r.length!==n)throw Error("residual length");const d=new Uint8Array(n),out=new Int8Array(n);for(let i=0;i<n;i++){const v=(p.predict()+r[i]+1)%3;d[i]=v;out[i]=v-1;p.observe(v);}if(!equalBytes(await sha256(d),f.subarray(40,72)))throw Error("predictive output digest");return out;
}

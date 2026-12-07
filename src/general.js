// General finite-state HMM, discrete observations, log-domain inference.
export class KifaError extends RangeError {constructor(code,message){super(message);this.name="KifaError";this.code=code;}}
const fail=(code,message)=>{throw new KifaError(code,message);};
const LIMITS=Object.freeze({maxStates:64,maxSymbols:256,maxLength:16384,maxCells:1048576,maxWork:50000000});
export const GENERAL_LIMITS=LIMITS;
const integer=(v,lo,hi)=>Number.isSafeInteger(v)&&v>=lo&&v<=hi;
function budget(opts){const b={...LIMITS};for(const k of Object.keys(b)){if(opts[k]!==undefined){if(!integer(opts[k],1,b[k]))fail("INVALID_OPTION",k);b[k]=opts[k];}}return b;}
function prob(row,n){if(!Array.isArray(row)||row.length!==n||Array.from(row).some(x=>!Number.isFinite(x)||x<0||x>1)||Math.abs(row.reduce((a,x)=>a+x,0)-1)>1e-10)fail("INVALID_MODEL","probability row");return row.map(Math.log);}
const lse=(a,b)=>{if(a===-Infinity)return b;if(b===-Infinity)return a;const m=Math.max(a,b);return m+Math.log1p(Math.exp(Math.min(a,b)-m));};
const best=a=>{let k=0;for(let i=1;i<a.length;i++)if(a[i]>a[k])k=i;return k;};
export function solveSequence(model,observations,opts={}){
 if(!opts||typeof opts!=="object")fail("INVALID_OPTION","options");
 const b=budget(opts),objective=opts.objective??"posterior",threshold=opts.threshold??.8,signal=opts.signal;
 if(!["map","posterior","cost"].includes(objective)||!Number.isFinite(threshold)||threshold<0||threshold>1)fail("INVALID_OPTION","objective or threshold");
 if(signal?.aborted)fail("CANCELLED","aborted before inference");
 const m=model?.initial?.length,k=model?.emission?.[0]?.length;
 if(!integer(m,1,b.maxStates)||!integer(k,1,b.maxSymbols))fail("INVALID_MODEL","dimensions");
 if(!Array.isArray(model.transition)||model.transition.length!==m||!Array.isArray(model.emission)||model.emission.length!==m)fail("INVALID_MODEL","matrix dimensions");
 const pi=prob(model.initial,m),a=model.transition.map(r=>prob(r,m)),e=model.emission.map(r=>prob(r,k));
 if(!Array.isArray(observations)&&!(observations instanceof Int32Array)&&!(observations instanceof Int8Array))fail("INVALID_INPUT","observations");
 const n=observations.length;
 if(n>b.maxLength||n*m>b.maxCells||n*m*m*3>b.maxWork)fail("LIMIT_EXCEEDED","inference budget");
 const o=Array.from(observations);if(o.some(v=>v!==null&&!integer(v,0,k-1)))fail("INVALID_INPUT","observation index");
 const loss=opts.loss;if(objective==="cost"&&(!Array.isArray(loss)||loss.length!==m||loss.some(r=>!Array.isArray(r)||r.length!==m||Array.from(r).some(x=>!Number.isFinite(x)||x<0||x>1e9))))fail("INVALID_OPTION","loss[truth][decision]");
 if(!n)return {states:[],posterior:[],confidence:[],uncertain:[],logLikelihood:0,expectedLoss:0,objective};
 const emission=(t,j)=>o[t]===null?0:e[j][o[t]];
 const tick=t=>{if((t&63)===0&&signal?.aborted)fail("CANCELLED","inference cancelled");};
 const fw=new Float64Array(n*m),ptr=objective==="map"?new Int32Array(n*m):null;
 let v=pi.map((x,j)=>x+emission(0,j));fw.set(v);
 if(v.every(x=>x===-Infinity))fail("NO_PATH","impossible observation");
 for(let t=1;t<n;t++){tick(t);const next=new Array(m);
  for(let j=0;j<m;j++){let sum=-Infinity,max=-Infinity,p=0;for(let i=0;i<m;i++){sum=lse(sum,fw[(t-1)*m+i]+a[i][j]);if(ptr){const q=v[i]+a[i][j];if(q>max){max=q;p=i;}}}fw[t*m+j]=sum+emission(t,j);if(ptr){next[j]=max+emission(t,j);ptr[t*m+j]=p;}}
  if(ptr)v=next;if(fw.subarray(t*m,(t+1)*m).every(x=>x===-Infinity))fail("NO_PATH","impossible observation");
 }
 const evidence=fw.subarray((n-1)*m,n*m).reduce(lse,-Infinity);
 const posterior=new Array(n);let tail=new Array(m).fill(0);
 for(let t=n-1;t>=0;t--){tick(t);const log=Array.from({length:m},(_,i)=>fw[t*m+i]+tail[i]);const z=log.reduce(lse,-Infinity);posterior[t]=log.map(x=>Math.exp(x-z));if(t){const prev=new Array(m);for(let i=0;i<m;i++){let s=-Infinity;for(let j=0;j<m;j++)s=lse(s,a[i][j]+emission(t,j)+tail[j]);prev[i]=s;}tail=prev;}}
 let states;if(ptr){states=new Array(n);states[n-1]=best(v);for(let t=n-1;t>0;t--)states[t-1]=ptr[t*m+states[t]];}else if(objective==="cost"){states=posterior.map(p=>{let j0=0,low=Infinity;for(let j=0;j<m;j++){const risk=p.reduce((s,x,i)=>s+x*loss[i][j],0);if(risk<low){low=risk;j0=j;}}return j0;});}else states=posterior.map(best);
 const confidence=states.map((j,t)=>posterior[t][j]),expectedLoss=objective==="map"?-Math.expm1(Math.min(0,v[states[n-1]]-evidence)):posterior.reduce((s,p,t)=>s+(objective==="cost"?p.reduce((z,x,i)=>z+x*loss[i][states[t]],0):1-p[states[t]]),0);
 return {states,posterior,confidence,uncertain:confidence.map(x=>x<threshold),logLikelihood:evidence,expectedLoss,objective};
}

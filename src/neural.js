// Tiny ternary autoregressive classifier. Not a Transformer or Microsoft BitNet.
const W=24,I=16,H=4,N=5+W*I+3*(W+1),MAGIC=[75,80,77,49,2];
const best=a=>{let j=0;for(let i=1;i<a.length;i++)if(a[i]>a[j])j=i;return j;};
const hidden=(m,h)=>Array.from({length:W},(_,j)=>{let z=0;for(let i=0;i<H;i++)z+=m[5+j*I+4*i+h[i]]-1;return z>0?1:z<0?-1:0;});
const quant=x=>x>0?1:x<0?-1:0;
const shift=(h,x)=>{h.shift();h.push(x);};
export function neuralPredictor(model){
 if(!(model instanceof Uint8Array)||model.length!==N||MAGIC.some((v,i)=>model[i]!==v)||model.subarray(5).some(x=>x>2))throw RangeError("neural model");
 const m=Uint8Array.from(model),h=[3,3,3,3],offset=5+W*I;
 // Precompute every context, deterministic small lookup derived from actual weights.
 const table=new Uint8Array(256);
 for(let q=0;q<256;q++){const ctx=[q>>6,(q>>4)&3,(q>>2)&3,q&3],a=hidden(m,ctx);a.push(1);table[q]=best([0,1,2].map(k=>a.reduce((s,v,j)=>s+v*(m[offset+k*(W+1)+j]-1),0)));}
 return {predict:()=>table[((h[0]*4+h[1])*4+h[2])*4+h[3]],observe:x=>shift(h,x)};
}
export function trainNeural(samples,{seed=20261207,epochs=4}={}){
 if(!Array.isArray(samples)||!samples.length||samples.length>4096||!Number.isInteger(seed)||seed<1||seed>0xffffffff||!Number.isInteger(epochs)||epochs<1||epochs>8)throw RangeError("neural options");
 let n=0;for(const x of samples){if((!Array.isArray(x)&&!(x instanceof Int8Array))||(n+=x.length)>524288||x.length>262144)throw RangeError("neural budget");for(const v of x)if(v!==-1&&v!==0&&v!==1)throw RangeError("trit");}if(!n||n*epochs>2097152)throw RangeError("neural training work");
 const m=new Uint8Array(N);m.set(MAGIC);for(let i=5;i<5+W*I;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;m[i]=(seed>>>16)%3;}
 const features=Array.from({length:256},(_,q)=>[...hidden(m,[q>>6,(q>>4)&3,(q>>2)&3,q&3]),1]),shadow=Array.from({length:3},()=>new Int8Array(W+1));
 for(let e=0;e<epochs;e++)for(const seq of samples){let ctx=255;for(const t of seq){const y=t+1,a=features[ctx],p=best(shadow.map(row=>a.reduce((s,v,j)=>s+v*quant(row[j]),0)));if(p!==y)for(let j=0;j<a.length;j++){shadow[y][j]=Math.max(-8,Math.min(8,shadow[y][j]+a[j]));shadow[p][j]=Math.max(-8,Math.min(8,shadow[p][j]-a[j]));}ctx=((ctx&63)<<2)|y;}}
 const offset=5+W*I;for(let k=0;k<3;k++)for(let j=0;j<=W;j++)m[offset+k*(W+1)+j]=quant(shadow[k][j])+1;return m;
}
export const NEURAL_PROFILE=Object.freeze({context:4,hidden:24,ternaryWeights:459,modelBytes:464,architecture:"fixed ternary hidden features + trained ternary output"});

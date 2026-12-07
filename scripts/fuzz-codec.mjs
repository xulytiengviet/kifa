import assert from "node:assert/strict";import {encodeFrame,decodeFrame,KifaCodecError} from "../packages/codec/index.js";
const n=Number(process.argv[2]??1000000);if(!Number.isSafeInteger(n)||n<1||n>1000000)throw Error("fuzz count");
let s=0x4b494641;const next=()=>s=(Math.imul(s,1664525)+1013904223)>>>0;
const corpus=Array.from({length:128},(_,i)=>encodeFrame(Array.from({length:i},()=>next()%3-1),{mode:i%2?"raw":"huffman"}));
let accepted=0,rejected=0;const limits={maxTrits:256,maxFrameBytes:512};
for(let i=0;i<n;i++){let b;if(i%4===0)b=Uint8Array.from({length:next()%64},()=>next()>>>24);else {b=corpus[next()%corpus.length].slice();const j=next()%b.length;b[j]^=1<<(next()%8);if(i%11===0)b=b.slice(0,next()%b.length);}
 try{const x=decodeFrame(b,limits);assert(x.length<=256);assert(x.every(v=>v===-1||v===0||v===1));assert.deepEqual(decodeFrame(encodeFrame(x,{mode:"raw",...limits}),limits),x);accepted++;}catch(e){if(!(e instanceof KifaCodecError))throw e;rejected++;}}
console.log(JSON.stringify({suite:"KTF1 deterministic mutation fuzz",cases:n,accepted,rejected,seed:"0x4b494641",crashes:0,limits}));

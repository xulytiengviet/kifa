import {encodeFrame,decodeFrame} from "../packages/codec/index.js";
import {checkTrits} from "./model.js";
const HEADER=20, MAX=65536;
function crc(bytes){let c=0xffffffff;for(const b of bytes){c^=b;for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0);}return (c^0xffffffff)>>>0;}
// KTP1 wraps KTF1 with sequence number, length and CRC32 for accidental corruption only.
export function packPacket(trits,sequence=0){
 checkTrits(trits);if(trits.length>MAX||!Number.isInteger(sequence)||sequence<0||sequence>0xffffffff)throw new RangeError("packet limit");
 const frame=encodeFrame(trits,{maxTrits:MAX,maxFrameBytes:MAX}),out=new Uint8Array(HEADER+frame.length),v=new DataView(out.buffer);out.set([75,84,80,49]);v.setUint32(4,sequence);v.setUint32(8,frame.length);v.setUint32(12,trits.length);out.set(frame,HEADER);v.setUint32(16,crc(out));return out;
}
export function unpackPacket(input,{expectedSequence}={}){
 if(!(input instanceof Uint8Array)||input.length<HEADER||input.length>HEADER+MAX)throw new RangeError("packet length");
 const a=Uint8Array.from(input),v=new DataView(a.buffer);if(a[0]!==75||a[1]!==84||a[2]!==80||a[3]!==49)throw new RangeError("packet magic");
 const seq=v.getUint32(4),len=v.getUint32(8),count=v.getUint32(12),checksum=v.getUint32(16);if(len!==a.length-HEADER||count>MAX||expectedSequence!==undefined&&seq!==expectedSequence)throw new RangeError("packet metadata");
 v.setUint32(16,0);if(crc(a)!==checksum)throw new RangeError("packet CRC mismatch");
 const trits=decodeFrame(a.subarray(HEADER),{maxTrits:MAX,maxFrameBytes:MAX});if(trits.length!==count)throw new RangeError("packet count");return {sequence:seq,trits};
}
export function* packStream(input,{chunkSize=4096,start=0}={}){
 if(!Number.isInteger(chunkSize)||chunkSize<1||chunkSize>MAX||!Number.isInteger(start)||start<0||start>0xffffffff)throw new RangeError("stream options");
 let chunk=[],seq=start;for(const t of input){if(t!==-1&&t!==0&&t!==1)throw new RangeError("trit");chunk.push(t);if(chunk.length===chunkSize){yield packPacket(chunk,seq++);chunk=[];}}if(chunk.length)yield packPacket(chunk,seq);
}
export function* unpackStream(packets,{start=0,expectedPackets,expectedTrits}={}){if(!Number.isInteger(start)||start<0||start>0xffffffff||[expectedPackets,expectedTrits].some(v=>v!==undefined&&(!Number.isSafeInteger(v)||v<0)))throw new RangeError("stream options");let seq=start,count=0,total=0;for(const p of packets){if(seq>0xffffffff||expectedPackets!==undefined&&count>=expectedPackets)throw new RangeError("extra packet");const r=unpackPacket(p,{expectedSequence:seq++});count++;total+=r.trits.length;if(expectedTrits!==undefined&&total>expectedTrits)throw new RangeError("extra trits");yield* r.trits;}if(expectedPackets!==undefined&&count!==expectedPackets||expectedTrits!==undefined&&total!==expectedTrits)throw new RangeError("truncated stream");}

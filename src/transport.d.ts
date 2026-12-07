import type {Trit} from "./signal.js";
export declare function packPacket(trits:Trit[]|Int8Array,sequence?:number):Uint8Array;
export declare function unpackPacket(input:Uint8Array,options?:{expectedSequence?:number}):{sequence:number;trits:Int8Array};
export declare function packStream(input:Iterable<Trit>,options?:{chunkSize?:number;start?:number}):Generator<Uint8Array>;
export declare function unpackStream(packets:Iterable<Uint8Array>,options?:{start?:number;expectedPackets?:number;expectedTrits?:number}):Generator<Trit>;

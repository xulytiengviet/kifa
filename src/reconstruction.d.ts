export interface ReconstructionAdapter{readonly id:string;encode(s:string):string;decode(s:string):string;}
export declare function trainDictionary(samples:Uint8Array[],options?:{blockSize?:number;maxEntries?:number}):Uint8Array;
export declare function cvnssAdapter(converter:{VERSION:string;fromCqn(s:string):{cvss:string};fromCvss(s:string):{cqn:string}},id:string):ReconstructionAdapter;
export declare function reconstructEncode(input:Uint8Array,options?:{shared?:Uint8Array;adapter?:ReconstructionAdapter}):Promise<Uint8Array>;
export declare function reconstructDecode(frame:Uint8Array,options?:{shared?:Uint8Array;adapter?:ReconstructionAdapter}):Promise<Uint8Array>;
export declare const RECONSTRUCTION_LIMITS:Readonly<{maxInputBytes:number;headerBytes:number;maxDictionaryEntries:number}>;

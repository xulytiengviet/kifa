import type {ReconstructionAdapter} from "./reconstruction.js";
import type {KnowledgeStore} from "./knowledge.js";
export interface UniversalOptions{models?:Uint8Array[];shared?:Uint8Array;adapter?:ReconstructionAdapter;}
export declare function bytesToPredictiveTrits(input:Uint8Array,options?:{base27?:boolean}):Int8Array;
export declare function universalEncode(input:Uint8Array,options?:UniversalOptions):Promise<Uint8Array>;
export declare function universalDecode(input:Uint8Array,options?:UniversalOptions):Promise<Uint8Array>;
export declare function knowledgeOptions(store:KnowledgeStore,options:{modelNames?:string[];dictionaryName?:string;expectedHead:string;adapter?:ReconstructionAdapter}):UniversalOptions;

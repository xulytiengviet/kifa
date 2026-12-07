export type Trit=-1|0|1;
export interface SignalModel{initial:number[];transition:number[][];emission:number[][];weight?:number;ngram?:{order:number;rows:Record<string,number[]>};}
export interface Pair{clean:Trit[]|Int8Array;noisy:Trit[]|Int8Array;}
export declare function posteriorDecode(observations:Trit[]|Int8Array,model?:SignalModel,options?:{threshold?:number}):{path:Trit[];posterior:number[][];confidence:number[];uncertain:boolean[];expectedErrors:number;logLikelihood:number};
export declare function fitSignal(pairs:Pair[],options?:{alpha?:number;order?:number}):SignalModel;
export declare function selectSignalModel(model:SignalModel,validation:Pair[],options?:{weights?:number[];objective?:"posterior"|"viterbi"}):{model:SignalModel;scores:{weight:number;errors:number;ter:number}[];objective:string;total:number};
export declare class EdgeFilter{constructor(model?:SignalModel,options?:{emissions?:number[][][];threshold?:number});reset():void;push(input:Trit|null|(Trit|null)[]):{state:Trit;posterior:number[];confidence:number;uncertain:boolean;missing:number};}
export declare class TritQuantizer{constructor(options:{low:number;high:number;hysteresis?:number});push(x:number|null):Trit|null;reset():void;}
export declare function signalMetrics(actual:Trit[]|Int8Array,reference:Trit[]|Int8Array):{n:number;errors:number;ter:number;confusion:number[][];events:{reference:number;predicted:number;matched:number;missed:number;false:number;recall:number|null;precision:number|null}};

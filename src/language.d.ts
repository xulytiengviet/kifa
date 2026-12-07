export type InputMode="plain"|"auto"|"telex"|"vni"|"cvss"|"unicode";
export interface Options{mode?:InputMode;correct?:boolean;preserve?:boolean;}
export interface Token{input:string;selected:string;source:string;candidates:string[];cvss?:{canonical:string;critical:boolean;candidates:string[]};}
export interface Model{schema:"kifa-ngram-v1";dataset:"Vcorplus-20M";version:"1.0.0";revision:string;manifestSha256:string;words:[string,number][];bigrams:[number,number,number][];trigrams:[number,number,number,number][];}
export interface Result{text:string;cvss:string;tokens:Token[];protectedSpans:{start:number;end:number;text:string}[];model:string;edits:number;warnings:string[];}
export interface Metrics{referenceCount:number;errors:number;spellingErrors:number;ser:number|null;spellingSer:number|null;}
export interface Engine{restore(text:string,options?:Options):{text:string;cvss:string;tokens:Token[]};predictNext(text:string,options?:Options&{limit?:number}):{word:string;probability:number}[];}
export declare const MAX_MODEL_BYTES:number,VCOR_REVISION:string,VCOR_MANIFEST:string;
export declare function validateModel(m:unknown):Model;
export declare function readVerifiedModel(bytes:Uint8Array,expected:string):Promise<Model>;
export declare function createVcorIME(model:Model,options?:{smoothing?:[number,number];contextual?:boolean;maxCandidates?:number;correctKnown?:boolean;observedWeight?:number;unknownEditPenalty?:number;knownEditPenalty?:number}):Engine;
export declare class KiFa{constructor(options?:{model?:Model|null;smoothing?:[number,number];correctKnown?:boolean});normalize(text:string):string;process(text:string,options?:Options):Result;restore(text:string,options?:Options):Result;correct(text:string,options?:Options):Result;predict(text:string,options?:Options&{limit?:number}):{word:string;probability:number}[];evaluate(actual:string,reference:string):Metrics;explain(text:string,options?:Options):Pick<Result,"model"|"tokens"|"protectedSpans"|"warnings">;}

export interface FiniteModel{initial:number[];transition:number[][];emission:number[][];}
export interface SolveOptions{objective?:"map"|"posterior"|"cost";loss?:number[][];threshold?:number;maxStates?:number;maxSymbols?:number;maxLength?:number;maxCells?:number;maxWork?:number;signal?:AbortSignal;}
export interface SequenceResult{states:number[];posterior:number[][];confidence:number[];uncertain:boolean[];logLikelihood:number;expectedLoss:number;objective:string;}
export declare class KifaError extends RangeError{code:string;}
export declare const GENERAL_LIMITS:Readonly<Record<string,number>>;
export declare function solveSequence(model:FiniteModel,observations:(number|null)[]|Int32Array|Int8Array,opts?:SolveOptions):SequenceResult;

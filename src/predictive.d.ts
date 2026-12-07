export declare const PREDICTIVE_LIMIT:number;
export declare function trainPredictor(samples:(Int8Array|number[])[]):Uint8Array;
export declare function hmmPredictor(options?:{initial?:number[];transition?:number[][];emission?:number[][]}):Uint8Array;
export declare function predictiveEncode(input:Int8Array|number[],model:Uint8Array):Promise<Uint8Array>;
export declare function predictiveDecode(input:Uint8Array,model:Uint8Array):Promise<Int8Array>;

export type Trit = -1 | 0 | 1;
export type Mode = "auto" | "raw" | "huffman";
export interface Limits { maxTrits?: number; maxFrameBytes?: number }
export interface EncodeOptions extends Limits { mode?: Mode }
export interface FrameInfo {
  format: "KTF1";
  mode: "raw" | "huffman";
  tritCount: number;
  payloadDigits: number;
  headerBytes: number;
  frameBytes: number;
}
export type ErrorCode = "INVALID_FRAME" | "INVALID_TRIT" | "INVALID_OPTION" | "LIMIT_EXCEEDED" | "DIGEST_MISMATCH" | "CRYPTO_UNAVAILABLE";
export declare const FORMAT: "KTF1";
export declare const DEFAULT_LIMITS: Readonly<Required<Limits>>;
export declare class KifaCodecError extends RangeError {
  readonly code: ErrorCode;
  constructor(code: ErrorCode, message: string);
}
export declare function encodeFrame(trits: readonly Trit[] | Int8Array, options?: EncodeOptions): Uint8Array;
export declare function inspectFrame(frame: Uint8Array, options?: Limits): FrameInfo;
export declare function decodeFrame(frame: Uint8Array, options?: Limits): Int8Array;
export declare function frameSha256(frame: Uint8Array, options?: Limits): Promise<string>;
export declare function decodeVerifiedFrame(frame: Uint8Array, expectedSha256: string, options?: Limits): Promise<Int8Array>;

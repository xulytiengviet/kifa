// Keep the original KiFa API's number[] return type. The standalone SDK returns Int8Array.
import { decodeFrame as decodeTypedFrame } from "../packages/codec/index.js";
export { encodeFrame } from "../packages/codec/index.js";

export function decodeFrame(frame, options) {
  return Array.from(decodeTypedFrame(frame, options));
}

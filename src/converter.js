// The original UMD converter exports through CommonJS in Node and globalThis in browsers.
import * as umd from "../vendor/cvnss4-converter.js";

export default umd.default ?? globalThis.CVNSSConverter;

#!/usr/bin/env node
import { closeSync, constants, fstatSync, openSync, readFileSync, readSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { DEFAULT_LIMITS, decodeFrame, encodeFrame } from "../packages/codec/index.js";
import {
  DEFAULT_MODEL, baumWelch, createIME, decode, formatTrits, forwardBackward, parseTrits, trainNGram
} from "../src/index.js";

const usage = `kifa decode <trits> [--method viterbi|dijkstra|astar] [--model file.json]
kifa infer <trits> [--model file.json]
kifa train <observations.json> [--model file.json] [--iterations 15]
           [--clean clean-trits.json --order 3 --weight 0.35]
kifa pack <trits> <output.ktf> [--mode auto|raw|huffman] [--max-trits N] [--max-bytes N]
kifa unpack <input.ktf> [--max-trits N] [--max-bytes N]
kifa ime <text> [--mode auto|plain|telex|vni|cvss|unicode] [--correct] [--corpus sentences.txt]
kifa predict <text> [--limit 5] [--corpus sentences.txt]

Quote input text. Trits can be written as "-0++" or "-1,0,+1,+1".`;

function readJSON(path) {
  const bytes = readFileSync(path);
  // Windows PowerShell 5 writes redirected output as UTF-16LE with a BOM.
  const encoding = bytes[0] === 0xff && bytes[1] === 0xfe ? "utf16le" : "utf8";
  return JSON.parse(bytes.toString(encoding).replace(/^\uFEFF/, ""));
}
const print = value => process.stdout.write(JSON.stringify(value, null, 2) + "\n");
function frameLimits(flags) {
  function limit(name, fallback) {
    if (flags[name] === undefined) return fallback;
    const n = Number(flags[name]);
    if (!/^\d+$/.test(flags[name]) || !Number.isSafeInteger(n) || n > 0xffffffff) {
      throw new RangeError("invalid --" + name);
    }
    return n;
  }
  return { maxTrits: limit("max-trits", DEFAULT_LIMITS.maxTrits), maxFrameBytes: limit("max-bytes", DEFAULT_LIMITS.maxFrameBytes) };
}

function readFrameFile(path, cap) {
  const fd = openSync(path, constants.O_RDONLY | (constants.O_NONBLOCK ?? 0));
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.size > cap) throw new RangeError("expected a regular frame file within --max-bytes");
    const frame = new Uint8Array(stat.size);
    let done = 0;
    while (done < frame.length) {
      const n = readSync(fd, frame, done, frame.length - done, null);
      if (!n) throw new Error("frame file changed while reading");
      done += n;
    }
    if (readSync(fd, new Uint8Array(1), 0, 1, null)) throw new Error("frame file changed while reading");
    return frame;
  } finally { closeSync(fd); }
}

const flagsByCommand = {
  decode: ["method", "model"], infer: ["model"], train: ["model", "iterations", "clean", "order", "weight"],
  pack: ["mode", "max-bytes", "max-trits"], unpack: ["max-bytes", "max-trits"], ime: ["mode", "correct", "corpus"], predict: ["mode", "correct", "limit", "corpus"]
};

function main([command, ...args]) {
  if (!command || ["help", "-h", "--help"].includes(command)) return console.log(usage);
  if (!Object.hasOwn(flagsByCommand, command)) throw new RangeError("unknown command: " + command);
  const positionalCount = command === "pack" ? 2 : 1;
  if (args.length < positionalCount) throw new RangeError("missing argument\n" + usage);
  const [input, output] = args.splice(0, positionalCount);
  const options = Object.fromEntries(flagsByCommand[command].map(flag => [
    flag, { type: flag === "correct" ? "boolean" : "string" }
  ]));
  const { values } = parseArgs({ args, options });
  const saved = values.model ? readJSON(values.model) : DEFAULT_MODEL;
  let model = saved.model ?? saved;
  switch (command) {
    case "decode": return print(decode(parseTrits(input), model, { method: values.method }));
    case "infer": return print(forwardBackward(parseTrits(input), model));
    case "train": {
      if (values.clean) {
        const ngram = trainNGram(readJSON(values.clean), { order: Number(values.order ?? 3) });
        model = { ...model, ngram, weight: Number(values.weight ?? model.weight ?? 0.35) };
      } else if (values.order !== undefined || values.weight !== undefined) {
        throw new RangeError("--order and --weight configure --clean");
      }
      return print(baumWelch(readJSON(input), model, { iterations: Number(values.iterations ?? 15) }));
    }
    case "pack": {
      const frame = encodeFrame(parseTrits(input), { mode: values.mode, ...frameLimits(values) });
      writeFileSync(output, frame, { flag: "wx" });
      return print({ bytes: frame.length, mode: frame[4] ? "huffman" : "raw" });
    }
    case "unpack": {
      const limits = frameLimits(values);
      return console.log(formatTrits(decodeFrame(readFrameFile(input, limits.maxFrameBytes), limits)));
    }
    default: {
      const sentences = values.corpus ? readFileSync(values.corpus, "utf8").split(/\r?\n/) : undefined;
      const ime = createIME(sentences);
      if (command === "ime") return print(ime.restore(input, values));
      return print(ime.predictNext(input, { ...values, limit: Number(values.limit ?? 5) }));
    }
  }
}

try {
  main(process.argv.slice(2));
} catch (error) {
  console.error("kifa:", error.message);
  process.exitCode = 1;
}

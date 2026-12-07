#!/usr/bin/env node
import { readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import {
  DEFAULT_MODEL, baumWelch, createIME, decode, decodeFrame, encodeFrame, formatTrits, forwardBackward, parseTrits, trainNGram
} from "../src/index.js";

const usage = `kifa decode <trits> [--method viterbi|dijkstra|astar] [--model file.json]
kifa infer <trits> [--model file.json]
kifa train <observations.json> [--model file.json] [--iterations 15]
           [--clean clean-trits.json --order 3 --weight 0.35]
kifa pack <trits> <output.ktf> [--mode auto|raw|huffman]
kifa unpack <input.ktf>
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
const flagsByCommand = {
  decode: ["method", "model"], infer: ["model"], train: ["model", "iterations", "clean", "order", "weight"],
  pack: ["mode"], unpack: [], ime: ["mode", "correct", "corpus"], predict: ["mode", "correct", "limit", "corpus"]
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
      const frame = encodeFrame(parseTrits(input), { mode: values.mode });
      writeFileSync(output, frame, { flag: "wx" });
      return print({ bytes: frame.length, mode: frame[4] ? "huffman" : "raw" });
    }
    case "unpack":
      return console.log(formatTrits(decodeFrame(readFileSync(input))));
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

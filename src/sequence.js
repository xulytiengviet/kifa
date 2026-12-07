import { checkTrits } from "./model.js";

export function parseTrits(input) {
  const text = input.trim().replaceAll("−", "-");
  if (/^[-0+]*$/.test(text)) return Array.from(text, ch => "-0+".indexOf(ch) - 1);
  const parts = text.includes(",") ? text.split(",").map(s => s.trim()) : text.split(/\s+/);
  if (parts.some(s => !/^(?:-1|0|\+?1)$/.test(s))) throw new RangeError("invalid trit sequence");
  return parts.map(Number);
}

export function formatTrits(trits) {
  return Array.from(checkTrits(trits), trit => "-0+"[trit + 1]).join("");
}

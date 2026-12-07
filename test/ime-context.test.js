import test from "node:test";
import assert from "node:assert/strict";
import {createContextIME,evaluateText} from "../src/index.js";
test("context lattice retains two preceding syllables",()=>{
  const ime=createContextIME(["con ma đi","con ma đi","ba má về","ba má về"]);
  assert.equal(ime.restore("ba ma ve",{mode:"plain"}).text,"ba má về");
  assert.equal(ime.restore("con ma di",{mode:"plain"}).text,"con ma đi");
});
test("reference metrics distinguish accents and spelling",()=>{
  assert.deepEqual(evaluateText("toi yeu","tôi yêu"),{referenceCount:2,errors:2,spellingErrors:0,ser:1,spellingSer:0});
  assert.equal(evaluateText("tôi yêuu","tôi yêu").spellingSer,.5);
  assert.equal(evaluateText("","").ser,null);
  assert.throws(()=>evaluateText("x".repeat(4001),"x"),RangeError);
});
test("contextual typo index preserves numbers and layout",()=>{
  const ime=createContextIME(["tôi yêu tiếng Việt","tôi yêu tiếng Việt","tôi yêu tiếng Việt"]);
  assert.equal(ime.restore("toi yeu tiengg Viet",{mode:"plain",correct:true}).text,"tôi yêu tiếng Việt");
  assert.equal(ime.restore("ESP32\nAPI_v2",{mode:"plain",correct:true}).text,"ESP32\nAPI_v2");
});

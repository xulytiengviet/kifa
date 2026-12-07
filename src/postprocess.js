// Text-only adapter: never changes already-accented text automatically.
export function postprocessText(kifa,text,{source="ocr",apply=false,correct=false}={}){
 if(!["ocr","stt","tts","ime"].includes(source)||typeof text!=="string"||text.length>4000||!kifa||typeof kifa.process!=="function")throw new RangeError("postprocess input");
 const result=kifa.process(text,{mode:"plain",correct,preserve:true});
 return {source,original:text,text:apply?result.text:text,suggestion:result.text,applied:apply,model:result.model,changes:result.tokens.filter(t=>t.input!==t.selected),warnings:[...result.warnings,"Text-only proposal; not acoustic confidence, OCR geometry, semantic understanding or TTS synthesis."]};
}

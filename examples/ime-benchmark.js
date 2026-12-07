import { createIME, createContextIME, evaluateText } from "../src/index.js";
import { fold } from "../src/typing.js";
// Hand-authored holdout examples, not a representative Vietnamese corpus.
const gold=[
  "Hôm nay các em đến trường sớm.",
  "Chúng tôi đang nghiên cứu phương pháp xử lý tín hiệu.",
  "Người dân cần bảo vệ môi trường sống.",
  "Tôi muốn đọc sách trong thư viện.",
  "Dữ liệu được phân tích trên máy tính.",
  "Ngày mai bạn sẽ gặp tôi ở trường đại học.",
  "Các thiết bị được kết nối với hệ thống.",
  "Mẹ mua rau và cá ở chợ.",
  "Sinh viên viết báo cáo về biến đổi khí hậu.",
  "Kết quả phải được đánh giá bằng dữ liệu độc lập."
];
for(const correct of [false,true]) {
  const input=gold.map((s,i)=>{let x=fold(s.toLowerCase());if(correct){const words=x.split(" ");const j=words.findIndex((w,k)=>k>0 && /^[a-z]{4,}$/.test(w));if(j>=0)words[j]+=words[j].at(-1);x=words.join(" ");}return x;});
  for(const [name,engine] of [["bigram",createIME()],["trigram",createContextIME()]]) {
    let n=0,e=0,s=0;
    for(let i=0;i<gold.length;i++){const m=evaluateText(engine.restore(input[i],{mode:"plain",correct}).text,gold[i]);n+=m.referenceCount;e+=m.errors;s+=m.spellingErrors;}
    console.log(JSON.stringify({dataset:correct?"holdout-synthetic-typo":"holdout-clean-unaccented",name,referenceSyllables:n,errors:e,spellingErrors:s,SER:e/n,foldedSER:s/n,meetsTargets:e/n<.05&&s/n<.02}));
  }
}

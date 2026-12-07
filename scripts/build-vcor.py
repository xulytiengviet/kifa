"""Reproducible pruned syllable count model from pinned Vcorplus train."""
import argparse,collections,gzip,hashlib,heapq,json,pathlib,re,unicodedata
REV="12755876b4e60dd2d1e502696ea312471c023020"
MANIFEST="50a66f01521b5384aae5275b1fb32f87d9b7ea3fd5278d2df4f0a38a2d9a0bf5"
SOURCES={"uvw","tatoeba","kubernetes","vie1934"}
def sha(b):return hashlib.sha256(b).hexdigest()
def require(ok,msg):
    if not ok:raise ValueError(msg)
def fold(w):
    return "".join(c for c in unicodedata.normalize("NFD",w.lower()) if not unicodedata.category(c).startswith("M")).replace("đ","d")
def units(s):
    for w in re.findall(r"[^\W\d_]+|[^\s]",s.replace("_"," "),flags=re.UNICODE):
        w=unicodedata.normalize("NFC",w.lower())
        yield w if len(w)<=24 and re.fullmatch(r"[a-z]+",fold(w)) else None
def read(root,m,split):
    for item in m["files"]:
        name=item["path"]
        if not name.startswith(split+"/"):continue
        require(re.fullmatch(r"(train|validation|test)/part-\d{5}\.jsonl\.gz",name),"invalid path")
        raw=(root/name).read_bytes()
        require(len(raw)==item["bytes"] and sha(raw)==item["sha256"],"compressed hash mismatch "+name)
        digest=hashlib.sha256();rows=words=0
        with gzip.open(root/name,"rb") as stream:
            for line in stream:
                digest.update(line);r=json.loads(line);rows+=1;words+=r["words"]
                require(r["split"]==split and r["source"] in SOURCES and r["license"] and r["attribution"] and r["url"],"provenance mismatch")
                require(sha(r["text"].encode())==r["id"],"content id mismatch")
                yield r
        require(rows==item["rows"] and words==item["words"] and digest.hexdigest()==item["jsonl_sha256"],"shard mismatch "+name)
def write(path,obj):
    path.parent.mkdir(parents=True,exist_ok=True);path.write_text(json.dumps(obj,ensure_ascii=False,separators=(",",":"))+"\n",encoding="utf-8")
def top(counts,limit):
    return sorted(heapq.nlargest(limit,((n,k) for k,n in counts.items() if n>=2)),key=lambda x:x[1])
def sample(root,m,split,limit):
    heaps=collections.defaultdict(list)
    for r in read(root,m,split):
        for i,s in enumerate(r["segmented"].splitlines()):
            segment=[]
            for x in list(units(s))+[None]:
                if x is not None:segment.append(x);continue
                if 5<=len(segment)<=40:
                    text=" ".join(segment);key=int(sha((r["id"]+":"+str(i)+":"+text).encode())[:16],16);item=(-key,text);h=heaps[r["source"]]
                    if len(h)<limit:heapq.heappush(h,item)
                    elif item>h[0]:heapq.heapreplace(h,item)
                segment=[]
    return [{"source":src,"text":text} for src in sorted(heaps) for _,text in sorted(heaps[src],reverse=True)]
def main():
    ap=argparse.ArgumentParser();ap.add_argument("root",type=pathlib.Path);ap.add_argument("output",type=pathlib.Path);ap.add_argument("heldout",type=pathlib.Path);args=ap.parse_args()
    data=(args.root/"manifest.json").read_bytes();require(sha(data)==MANIFEST,"unexpected manifest");m=json.loads(data)
    require(m["version"]=="1.0.0" and m["by_split"]["train"]["words"]==19196879,"wrong release")
    vocab=collections.Counter();source=collections.Counter();records=sentences=0
    for r in read(args.root,m,"train"):
        records+=1
        for s in r["segmented"].splitlines():
            sentences+=1
            for w in units(s):
                if w is not None:vocab[w]+=1;source[r["source"]]+=1
    require(records==m["by_split"]["train"]["records"] and sentences==m["by_split"]["train"]["sentences"],"incomplete train")
    words=[["",0]]+[[w,n] for w,n in sorted(vocab.items(),key=lambda x:(-x[1],x[0]))[:18000]]
    ids={w:i for i,(w,_) in enumerate(words)};del vocab
    bi=collections.Counter();tri=collections.Counter()
    for r in read(args.root,m,"train"):
        for s in r["segmented"].splitlines():
            a=b=0
            for w in units(s):
                c=ids.get(w,0)
                if not c:a=b=0;continue
                bi[b,c]+=1;tri[a,b,c]+=1;a,b=b,c
    bigrams=[[a,b,n] for n,(a,b) in top(bi,300000)];del bi
    trigrams=[[a,b,c,n] for n,(a,b,c) in top(tri,400000)];del tri
    model=dict(schema="kifa-ngram-v1",dataset="Vcorplus-20M",version="1.0.0",revision=REV,manifestSha256=MANIFEST,words=words,bigrams=bigrams,trigrams=trigrams,training=dict(records=records,sentences=sentences,sourceTokens=dict(source),observedTokens=sum(source.values()),retainedTokens=sum(n for _,n in words),sourceWords=m["by_split"]["train"]["words"],pruned=True))
    write(args.output,model);require(args.output.stat().st_size<=24*1024*1024,"model size")
    write(args.heldout,{"validation":sample(args.root,m,"validation",100),"test":sample(args.root,m,"test",250)})
    print(json.dumps({"training":model["training"],"vocabulary":len(words)-1,"bigrams":len(bigrams),"trigrams":len(trigrams),"bytes":args.output.stat().st_size},ensure_ascii=False))
if __name__=="__main__":main()

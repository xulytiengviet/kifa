"""External public data; pinned author repository and expected Git blob IDs."""
import csv,hashlib,json,pathlib,sys
ROOT=pathlib.Path(sys.argv[1]);OUT=pathlib.Path(sys.argv[2])
FILES={"datatraining.txt":"2ec954aec32f93e75afb43676099cf17cd4434ec","datatest.txt":"fabde16ea48463cb12010e1126cd02f63470a366","datatest2.txt":"ba53ab46cd1e8b5aee73d475eebf6c3b9f5912a0"}
data={};hashes={};seen=set()
for name,expected in FILES.items():
    raw=(ROOT/name).read_bytes()
    assert hashlib.sha1(b"blob "+str(len(raw)).encode()+b"\0"+raw).hexdigest()==expected,name
    hashes[name]=hashlib.sha256(raw).hexdigest()
    rows=[]
    with (ROOT/name).open(newline="",encoding="utf-8-sig") as fh:
        reader=csv.reader(fh);header=next(reader)
        assert header==["date","Temperature","Humidity","Light","CO2","HumidityRatio","Occupancy"]
        for row in reader:
            assert len(row)==8 and row[0].isdigit()
            r=dict(zip(header,row[1:]))
            assert r["date"] not in seen, "duplicate timestamp across splits"
            seen.add(r["date"]);y=int(r["Occupancy"]);assert y in (0,1)
            rows.append([float(r["Light"]),float(r["CO2"]),y])
    data[name]=rows
assert [len(data[k]) for k in FILES]==[8143,2665,9752]
OUT.write_text(json.dumps({"dataset":"UCI Occupancy Detection 357","doi":"10.24432/C5X01N","license":"CC-BY-4.0","revision":"ba2b1d7b53a71292ff61b867d3e16f0e539c7eb6","sha256":hashes,"data":data},separators=(",",":")),encoding="utf-8")

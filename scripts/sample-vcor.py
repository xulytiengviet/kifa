"""Recreate fixed heldout sample without reading train; verify pinned manifest and heldout shard hashes."""
import json,pathlib,runpy,sys
s=runpy.run_path(str(pathlib.Path(__file__).with_name("build-vcor.py")))
root=pathlib.Path(sys.argv[1]);raw=(root/"manifest.json").read_bytes()
s["require"](s["sha"](raw)==s["MANIFEST"],"manifest mismatch")
m=json.loads(raw)
s["write"](pathlib.Path(sys.argv[2]),{"validation":s["sample"](root,m,"validation",100),"test":s["sample"](root,m,"test",250)})

# KiFa Language SDK — Long Ngo · 0.4.0-rc.1
MIT code; separate model license. Node 20+ and browser ESM. Typed export `kifa-tdvnh/language` (private local package, not npm registry). Import from clone or local tarball after vendor license review.
```js
import {KiFa,readVerifiedModel} from "kifa-tdvnh/language";
import {readFile} from "node:fs/promises";
const manifest=JSON.parse(await readFile("models/vcorplus-manifest.json","utf8"));
const model=await readVerifiedModel(await readFile("models/vcorplus.json"),manifest.sha256);
const kifa=new KiFa({model,smoothing:manifest.smoothing});
console.log(kifa.restore("toi dang nghien cuu tieng viet").text);
console.log(kifa.correct("toi yeu tiengg viet"));
```
API normalize, process, restore, correct, predict, evaluate, explain. Plain uses model; other modes retain legacy. Optional correctKnown experimental, high edit penalty. Protects common URLs, emails, mixed identifiers and numeric patterns, not full NER. Offsets UTF-16 NFC. 4,000 UTF-16 units, 24 MiB serialized model. Model not bundled in npm tarball. Browser downloads static same-origin data automatically on opening Bộ gõ, not text. Default plain mode uses verified deployed Vcorplus; no silent sample fallback. Built-in fallback is demo only.
## Rebuild
Clone pinned Vcorplus and run its verifier. In KiFa:
```sh
python3 scripts/build-vcor.py ../Vcorplus/data/v1 models/vcorplus.json /tmp/heldout.json
npm run bench:vcor -- models/vcorplus.json /tmp/heldout.json models/vcorplus-report.json
node scripts/model-manifest.mjs
npm test
```
No held-out text redistribution. CI stages assets in data branch. Targets SER <5%, folded SER <2% synthetic noise, candidate recall >=99%; human GOLD, domain scores and independent security review still required for Stable. Readiness 8–9/10 not established by code alone.

## SDK distribution acceptance
Run `npm run test:language-package` to exercise the private package from a fresh consumer directory without network access; `-- --types` additionally checks declarations. CI checks Node 20/22/24 on Linux and Node 22 on Windows/macOS. This is not a public npm release. Model artifacts are not included in the package. A separately reviewed distribution policy is required for the supplied converter.\n
For model promotion run `npm run gate:quality`. Its nonzero exit status must not be bypassed or reported as Stable. RC model may remain available with transparent benchmark. Verify model hash and rerun browser checks before replacing the published model.

# KiFa UARF — Long Ngo
Universal Adaptive Reconstruction Framework. Use shared reference plus exact residual, bounded periodic generator, Base27/KTF1 and reversible CVNSS4.0 only. No claim of reproducing Sloot's undocumented original. No universal fixed-size keys. Run npm run bench:reconstruction; compares hot/cold dictionary costs, raw, gzip, Brotli and preset-dictionary deflate. Exact bytes verified with SHA-256. Converter identity supplied by trusted caller, not independently authenticated by adapter. HMM/General solver remains a separate inference layer: predictions are uncertain, not lossless compression. Future work: content-addressed chunks, entropy-coded residual, model-assisted prediction with exact residual, independent real corpus/video benchmarks.

Mode 5 adds exact per-word residuals, preserving orthographic variants when canonical decoding differs. It does not correct the source text or rely on contextual guessing.

[Measured report](../models/reconstruction-benchmark.json). Mode 4 and 5 both selected on distinct synthetic Vietnamese examples; 8/8 exact. 49/49 tests, 5/5 CI. KRF1 has only targeted malformed-input tests; prior million-case fuzz applies to KTF1, not KRF1. No external review or video validation.

1.0 RC: KRP1/KPM1, KKS1 and KUF1 unify deterministic prediction and knowledge snapshots. See specs 0007–0010. KRF1 remains backward-readable. No actual neural video codec or BitNet runtime integration.

1.0 RC [benchmark and snapshots](../models/universal-benchmark.json), [pinned browser demo snapshot](../models/universal-knowledge.json). Shared model total 529 bytes, manifest 303 bytes. Train/test separated as specified in benchmark. Snapshot hash is integrity and identity, not a signature. Actual Vcorplus/BitNet models not included in these snapshots.

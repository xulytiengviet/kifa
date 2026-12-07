# KiFa readiness — 0.5 RC
Six pillars: mathematics, open specs, data, benchmark, SDK, verified security. Target >=90/100, not claimed. Math: bounded general solver and exhaustive oracle; open specs: draft 0001-0005; data: pinned Vcorplus + real signal contract (no real GOLD provided); benchmark: synthetic and cross-implementation conformance, external independent test pending; SDK: typed ESM + C11 MAP reference ABI + Python conformance oracle (not complete native SDK or Python production SDK); security: resource budgets, tail loss checks, mutation fuzz, strict release gate; independent pentest and signed build provenance pending. No external assessor report exists. 

External data benchmark added: UCI Occupancy Detection 357 (Candanedo 2016, CC BY 4.0, https://doi.org/10.24432/C5X01N), pinned author's repository and blob IDs. Original train split chronologically into train/validation; original two test files untouched. Binary real sensor example, not independent assessor/field deployment, no broad safety claim. See scripts/occupancy-data.py and examples/occupancy-benchmark.mjs.

## Measured evidence
CI run 47751922361: 44/44 tests, 160 JS/Python exhaustive cases, 160 C MAP cases, 300 JS/Python KTF1 vectors, 1,000,000 deterministic codec mutations (197,973 structurally accepted; 802,027 typed rejected; zero observed crashes), five jobs passed. UCI aggregate report: [occupancy-benchmark.json](../models/occupancy-benchmark.json). Posterior 644/12,417 errors, emission-only 640/12,417; no measured general superiority. Native C only Linux verified; JavaScript portability Windows/macOS/Linux. Not 90/100 yet.

0.6 RC adds experimental KRF1/KRD1. Its new decoder requires separate independent security review and fuzzing; the previous KTF1 fuzz result is not KRF1 evidence. No 90/100 claim.

0.6 reconstruction evidence: 49/49 tests, 5 CI jobs, 8 controlled exact roundtrips, matching supplied converter SHA-256. No independent KRF1 fuzz or security evaluation, no video reproduction, no Stable claim.

1.0 RC cumulative v0.7 predictive, v0.8 tiny ternary neural classifier, v0.9 in-memory versioned KKS1, 0010 unified exact bytes. C11 transform subset and targeted fuzz added. Stable gates remain closed pending independently verified reports; no claim of 90/100, actual BitNet deployment or production native SDK. 

1.0 RC evidence: CI 47766120215: 57/57, 5/5, 120 predictive C/JS vectors, 10,000 mutated reconstruction frames rejected (KRF1 8544, KUF1 756, KRP1 700); legacy 1M KTF1 fuzz. Published 3 distinct KKS1 roots; browser demo uses pinned root. UCI prefixes improved vs KRF1 but Brotli remains better. No production or independent readiness claim.

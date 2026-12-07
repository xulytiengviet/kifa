# KiFa 0.4 Signal / Edge / Codec / Language
Long Ngo — MIT original code. Signal is the central technology; language is a separate application.
## APIs
- `kifa-tdvnh/signal`: posteriorDecode (marginal minimum expected Hamming loss under model), fitSignal (paired labeled samples), selectSignalModel (validation-only lambda grid), EdgeFilter (causal first-order filter, independent emissions, missing observations), TritQuantizer (engineering thresholds/hysteresis), signalMetrics (TER/confusion/one-to-one positive event overlap).
- `kifa-tdvnh/transport`: KTP1 packet wrapper (20 bytes header: magic, sequence, KTF1 byte length, trit count, CRC32; big-endian fields; checksum computed with zeroed checksum field). Streaming generators operate on bounded blocks. CRC detects accidental corruption, not authentication or error correction. Missing final packet needs externally trusted length/count; no reliability guarantee. Existing KTF1 unchanged.
- `postprocessText`: text-only TTS/STT/OCR proposal, original retained unless explicit apply, no acoustic/semantic claims.
Run npm run bench:signal: five deterministic synthetic scenarios, 64 train / 32 validation / 64 test sequences each, 192 trits. Compare raw, majority, MAP, marginal posterior, adaptive, causal and two-sensor fusion. Report TER, positive event overlap recall, false events and timing; fusion not directly comparable to one-sensor methods. No claim of field validation.
## Acceptance
9/10 target for signal: reproducible correctness tests, independent labeled sensors, event miss/false alarm/latency limits set per application, model calibration, real hardware memory/energy, transport integrity and codec roundtrip. Biosignal requires ethics-approved consented data, device-specific validation, no diagnosis. Language 8/10 target: independent sentence/paragraph and real typo GOLD, SER <5%, folded SER <2%, semantic preservation human review. Current Vcorplus report 8.02%/2.18%; adaptive experiment PR 7 7.33%/2.28%, not promoted because spelling regressed. No automatic score certification.

## Measured synthetic results
See [full report](../models/signal-benchmark.json). Posterior improves four scenarios, but short-events matches raw TER; adaptive slightly worsens short-events. No blanket 9/10 claim. Two-sensor fusion has additional information and known second emission. Use event-level validation, not TER alone.

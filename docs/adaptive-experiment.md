# Adaptive KiFa experiment
Uses the same trained count model. Adds observation-conditioned left/right folded context evidence and tunable edit costs; Viterbi still exact on bounded lattice. Validation selects configuration, then evaluates on the previously published held-out sample. Do not treat the repeated test as a new independent blind benchmark. No model promotion unless evidence supports improvement; a true 5%/2% guarantee is not possible on arbitrary user text.
Validation uses the existing model and does not alter the live release.

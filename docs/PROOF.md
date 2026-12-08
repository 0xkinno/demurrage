# Proof

| Check | Result | Source |
| --- | --- | --- |
| Rust and TS index math agree | 8 TS tests, 6 Rust tests pass | `packages/core`, `programs/demurrage/src/index.rs` |
| Fee vs Jupiter on live positions | max diff 9 micro USD over 6 positions | `data/golden_probe.json` |
| Fork: four-band sweep | all bands correct, 0 resolver keys | `data/fork-results.json` |
| Quote port vs real binary | 0 bps error | fork test |
| Settle cost | 424 bytes, about 31k CU | `docs/FACTS.json` |

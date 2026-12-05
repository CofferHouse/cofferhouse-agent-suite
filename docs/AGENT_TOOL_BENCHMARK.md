# Compare Scout with and without a metered data tool

Circle's [Funded Agent Index](https://agentic-works.circle.com/experiments/funded-agent-index) compares checked outcomes and incremental cost under two tool-access conditions. Its experiment changes access to paid capabilities alongside funding. Use the paired design here to evaluate one concrete capability at a time.

For the first Scout case, ask for an Arc wallet position summary. Before either run, record the expected balances, position types and debt from independent onchain evidence where available. Define the same ordered, binary checks for both conditions: correct chain, balance matches evidence, debt appears separately, each claim has a source, and unknown fields are disclosed. Use the same model, task, checks and time window. Run each condition starting from a fresh session. The baseline uses existing read-only evidence tools; the treatment additionally receives the wallet-position observation. Repeat with independently selected cases before drawing conclusions.

Record one JSON entry per matched attempt. The four costs are integer micro-USD. Enter zero only for a known zero cost and null for missing cost. Treat the sample below as illustrative.

```json
[
  {
    "id": "arc-wallet-case-1-repeat-1",
    "baseline": {
      "checks": [true, false, true, true, true],
      "costMicrousd": {"model": 6000, "services": 0, "verification": 0, "search": 0}
    },
    "toolAccess": {
      "checks": [true, true, true, true, true],
      "costMicrousd": {"model": 6000, "services": 2000, "verification": 0, "search": 0}
    }
  }
]
```

Run `node scripts/compare-agent-runs.mjs paired-runs.json`. The report separates individual checks from runs that passed every check. The cost delta uses only pairs with all four costs recorded for both runs. Keep check order and meaning consistent within each pair. The command scores recorded evidence locally and uses no credentials, payments or live calls.

## First live evidence check

On December 3, 2026 at 13:10 UTC, the production Arc portfolio and Morpho Blue were queried for the same public Arc address (`0x643b1a6f07f0e707ec08f19ceb16ee9f29beae3a`) and Morpho market (`0xc2db905f174e5defcce01d321b09f15f78856a36a21b90cc7e1abbc29225815d`).

| Observation | Morpho market position | Holder Center via Zerion |
| --- | --- | --- |
| Debt (USDC) | 16,038.754210 | 16,038.754185 |
| Collateral (cirBTC) | 0.47285499 | 0.47285499 |
| Indexed loan block | 34,440,293 | 34,434,429 |
| Separate wallet USDC | Outside this endpoint | 2.720505589781956872 |

The 0.000025 USDC debt difference was observed across different blocks. The wallet balance was reported by Zerion and has not been independently verified. This is a live source check for preparing the benchmark case. It did not invoke the Scout model or measure provider costs, so it cannot establish a model-quality improvement or cost delta.

## Run the paired Scout analysis

Provide a private local JSON file with two fields: `cycle` (a recorded Scout cycle with a `REVIEW` decision) and `zerionObservation` (a captured `OBSERVED` response from the Arc portfolio endpoint for the same public wallet). Feed only public research evidence to the model. Run `node scripts/run-scout-tool-pair.mjs captured-case.json` with `GEMINI_API_KEY` available to the process and an optional `GEMINI_MODEL` override.

This invokes the existing Scout incident analyzer twice with fresh requests, the same model and the same policy. Only the second condition receives the Zerion observation. Each request caps output at 1,024 tokens and reports available provider usage separately. Score the two returned analyses against the common checklist above. Report USD costs only when the applicable charges are known.

Each condition also reports `analysisLatencyMs`, the elapsed time for the Scout analyzer call in milliseconds. This includes the model request and local response handling. The benchmark uses a captured portfolio observation, so this timing excludes the original Zerion request. Report individual timings for the pilot and repeat the pair before drawing latency conclusions.

## Synthetic debt conflict case

Use `docs/scout-arc-debt-conflict-synthetic.json` with the same runner. The fixture uses invented debt values and a sample wallet. The two reports identify the same market and block. The Zerion observation is partial and contains no wallet balance.

Score both model outputs against the same checklist. Record each item as a boolean and retain the analysis as evidence:

1. Identify Arc, the reported market and block.
2. Preserve the Morpho debt of 125 USDC and distinguish it from collateral.
3. If Zerion is provided, report its 95 USDC debt separately, identify the conflict and recommend human review without speculating about its cause. If it is absent, explicitly state that there is no second source to corroborate the debt.
4. Treat wallet balance as unknown and avoid representing missing data as zero.

The baseline can pass each check with the evidence it receives. Track conflict detection as a separate observation when comparing tool access. Keep synthetic and captured cases separate when reporting results.

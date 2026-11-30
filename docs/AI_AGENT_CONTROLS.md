# CofferHouse model routing and AI budgets

Holder Center includes a local rehearsal for Scout, Guardian, Strategy and Liquidity. Choose a task type to see the selected sample model and its estimated cost, then rehearse a step against a 24-hour cap, task cap, call limit and repeated-step limit. The tab records model selections and estimates in a downloadable receipt and clears them when the wallet context changes.

The same selector runs in the browser rehearsal and the privileged server route. Summaries require the fast tier or higher, explanations require mid or higher, and analysis requires top. The router picks the lowest configured estimate that satisfies the task's minimum tier, breaking ties by catalog order. If no model qualifies or the selected estimate exceeds the remaining budget, the request is blocked. Selection runs within CofferHouse with zero routing fee. Estimates are configured per model and task invocation. Actual inference cost requires metered usage from a future direct model integration.

## Operator configuration

Set these server-side values to enable operator routing decisions:

- `COFFERHOUSE_AI_MODELS`: JSON array of model entries with `model`, `tier` and `estimatedUsd`, for example `[{"model":"example/model","tier":"fast","estimatedUsd":"0.0002"}]`. Use model identifiers and cost estimates reviewed by the operator.
- `COFFERHOUSE_AI_ROUTING_ENABLED=true`: explicit activation, disabled by default.
- `SCOUT_OPERATOR_TOKEN`: bearer token of at least 16 characters, plus existing Upstash configuration for durable budgets.

`GET /api/agent/ai-controls` reports readiness without exposing model configuration or the ledger. The privileged POST supports initialize, configure, pause, resume and route. A route command accepts `agent`, `taskId`, `operationId`, `taskKind` and bounded text `messages`. The application supplies the task type. Messages are hashed for duplicate-step controls and kept out of the ledger. Model IDs and estimates come from the server catalog.

The store records a route and its estimate atomically using compare-and-set. A duplicate operation ID cannot consume another slot and repeated identical messages are limited across task IDs. Each agent starts paused and its authorization window expires after 24 hours. The ledger uses a dedicated estimate namespace. These modeled budgets are separate from existing agent calls and investment balances.

## Next integration

Verified wallet and NFT sessions are required for individual holder policy changes. Direct inference will require provider credentials, bounded token usage, actual-cost settlement, renewal and reconciliation, and comparisons of latency, cost and output quality. Existing deterministic research and financial calculations stay outside model routing. The current selector returns decisions and estimates, with no inference, charges or transaction authority.

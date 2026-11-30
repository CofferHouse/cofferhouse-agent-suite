# AI cost controls and optional Raeto routing

## Delivered scope

Holder Command Center now contains a separate AI controls panel for Scout, Guardian, Strategy and Liquidity. It offers 24-hour routing caps, per-task caps, call/repetition limits, pause/resume, a bounded rehearsal history and a sealed download. Preferences and rehearsals exist only in this tab, are cleared on wallet-context changes, and never prove NFT ownership, activate a provider, charge a balance or authorize a transaction. Actual paid usage stays unknown. Displayed costs are modeled routing fees, not observed charges or total agent operating cost.

A shared integer micro-USD budget engine implements reservations and settlement. Only the new optional Raeto routing adapter uses the durable server variant. It does not retrofit or cap existing Gemini analysis, Telegram delivery, model inference, trading, gas or investments. Each needs a separate authorization/budget integration. There is no promised holder subsidy or entitlement by NFT level.

## Operator-only backend

`GET /api/agent/ai-controls` reports safe local readiness, never keys, balances, owner records or provider health. `SETUP_REQUIRED`, `DISABLED`, and `OPERATOR_ONLY` are distinct. `holderPaidAccess` is always false. The endpoint is separate from the public research OpenAPI catalog; its POST is privileged and must never be installed as an unrestricted agent tool.

`POST /api/agent/ai-controls` requires `Authorization: Bearer SCOUT_OPERATOR_TOKEN` and configured Upstash durable storage. Missing authorization fails before any provider request. JSON body maximum 24 KB. No keys, provider URLs or clock overrides are accepted in the body.

Budget commands are `{agent, action, policy?}`, with actions initialize/configure/pause/resume and agents scout/guardian/strategy/liquidity. Policy fields: `periodUsd` and `taskUsd` as nonnegative canonical decimal USD strings (six fractional digits maximum), positive caps at most USD 100 per period; integer `maxCalls` 1..100 and `repeatLimit` 1..20. Initialize starts paused. Configure preserves operations and cannot reduce caps below committed usage. Expiry is fixed at initialization +24 hours, with no implicit reset. Up to 100 routing operations fit one budget record. This initial operator authorization window cannot auto-renew: a reviewed continuation/retention workflow is required before long-running operation.

The durable store uses atomic compare-and-set in `cofferhouse:ai-routing-budget:v1:AGENT`, separate from trading/USDC ledgers. Reservations count against agent and task caps before dispatch. Duplicate operation IDs never dispatch twice. Repeated identical routing inputs are limited across task IDs for ten minutes. Only one outstanding request per agent is allowed. Any unresolved reservation blocks further dispatch, including after an operator pause/resume. Unknown cost is held, never assumed zero or automatically refunded. Existing reservations may settle after pause/expiry; new dispatch cannot. There is no automatic timeout retry or fallback that could create another paid call. Provider results cannot raise limits or clear ledger records.

## Raeto setup, disabled by default

The operator must provide all of:

- `RAETO_ROUTING_KEY`: a **routing-only** Raeto key, server-side; create a separate key and cap its spend at Raeto.
- `RAETO_ROUTING_ENABLED=true`: explicit operator switch, in addition to durable storage and a resumed budget.
- `SCOUT_OPERATOR_TOKEN` (at least 16 characters) and the existing Upstash credentials.

CofferHouse cannot independently attest a key's permission type; the operator must select routing-only when creating it. Neither key nor operator token belongs in a browser, build bundle, repository, model prompt or holder form. No key or balance was created/funded by this implementation. No Raeto calls were made during verification; tests use fixtures.

An operator route command has action `route` plus `{agent, taskId, operationId, messages, models, floor?}`. Messages: 1..12 text system/user/assistant messages, at most 4,000 characters each and 16 KB combined. Models: exactly three explicit tier names `{fast,mid,top}`, each a bounded identifier. Optional floor mid/top. Route requests go only to fixed `https://api.raeto.cc/v1/route`, redirect denied, timeout eight seconds, response maximum 16 KB. Raeto sees the supplied messages; do not include private holder data. The persisted CofferHouse record contains a request hash, not the messages.

The adapter reserves USD 0.000200 before requesting a route. This is a configured conservative upper bound for the published standard routing-only price, not a live fee guarantee. A valid response must select a supplied tier/model respecting the floor and report a fee no larger than the reservation. Unknown/greater cost, malformed response, transport failure or settlement failure stops the operation; any unconfirmed reservation remains held and requires operator reconciliation. A selected model is **never called by this adapter**. Model price/quality, inference budgets and provider credential handling remain a later integration.

## Ordered follow-up

1. Verified wallet/NFT sessions and server-side per-holder authorization, isolated owner budgets and secure policy changes. Browser forms currently rehearse only.
2. Audited renewal and reconciliation of unresolved routing windows, with durable usage reporting to the verified holder.
3. Separate model inference budget/reservations; task-quality/cost/latency benchmarks against direct providers, privacy filters and explicit fallback policy.
4. Optional API distribution and payments after pricing, provider terms, payouts and demand are checked. Existing public research remains free/read-only.
5. Execution and financial account permissions remain separate and gated by reviews; no model suggestion may override deterministic risk policy.

## Sources reviewed 2026-11-30

- https://raeto.cc/developers#route
- https://raeto.cc/money
- https://raeto.cc/bench (first public run still announced as pending when reviewed)
- https://raeto.cc/risks

Original implementation against the documented HTTP interface; no Raeto source was copied. The public Claude plugin had no explicit license identified, and the service repository linked by the benchmark returned 404 during review. No SDK dependency, remote MCP, wallet, paywall, vault, rCREDIT, auto-top-up or listing registration was installed/enabled.

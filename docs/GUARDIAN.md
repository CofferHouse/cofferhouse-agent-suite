# Guardian

Guardian monitors an approved research intent. Because CofferHouse does not yet execute or custody funds, Guardian deliberately calls the subject an intent rather than a funded position.

## Lifecycle

1. Action Center creates a preview.
2. One human approval is recorded and remains valid for 15 minutes.
3. Guardian confirms that current evidence matches the approved target and records it as a baseline.
4. A later check requests fresh Lending or DEX observations and compares them with that baseline.

For lending intents, the operator can register the sealed Guardian receipt with the protected server endpoint while the 15-minute approval is still fresh. The operator token is entered transiently and is never saved by the browser. The protected watchlist accepts up to 20 unique Market IDs; adding or updating one target does not remove the others. Every scheduled Scout cycle now queries Guardian targets independently by exact Market ID and Arc chain, applies the current deterministic policy, evaluates Guardian independently and stores a new sealed receipt. Targets are not limited to Scout's first 20 listed markets. API failure or index absence produces `REVIEW` with a source diagnostic; it is not evidence of onchain disappearance. See [exact target lookup](GUARDIAN_EXACT_TARGETS_2026-10-31.md).

The server retains the latest receipt for every active target and up to 50 recent Guardian observations across the watchlist. `REVIEW` and `STOP_EXIT_RESEARCH` create per-target deduplicated webhook alerts when the optional alert service is configured. Removing a watch affects only that Market ID and preserves historical receipts.

An active durable incident is promoted into Agent Hub Mission Control and the unified attention inbox. The operator can acknowledge Scout and Guardian incidents independently; older acknowledgments remain available so acknowledging one incident does not make another appear reviewed.

Durable DEX watches are intentionally unavailable until a server-side DEX observation source is configured; a browser watchlist is not treated as server authority.

Guardian returns one bounded decision:

- `HOLD_RESEARCH`: evidence remains inside recorded limits;
- `REVIEW`: a warning, status change or material deterioration requires attention;
- `STOP_EXIT_RESEARCH`: the target disappeared, became `REJECT`, or exceeds a hard modeled-impact limit.

Default monitored conditions include a 10% liquidity decline, five-point utilization increase, 50% absolute 24-hour price movement and 2% modeled liquidity impact. The original deterministic policy status remains authoritative.

Guardian cannot withdraw, rebalance, swap or execute. Any future response must create a new Action Center intent. Its receipt records the baseline, current observation, decision and `automatedAction: false`.

## Vault watches (operator API)

The existing scheduled runtime also checks up to three exact Morpho vault addresses
on Arc. Vault watches are stored separately from lending watches. To approve the
capture of a fresh baseline, send `POST /api/guardian/vault-watch` with the existing
operator bearer token and JSON `{"vault":"0x…","approveBaseline":true}`. The server
retrieves and stores its own aligned, reconciled baseline. Partial observations
cannot register a watch. Re-registering replaces the baseline for that address.

Authenticated `GET /api/guardian/vault-watch` returns the active watches and their
latest sealed evidence. `DELETE /api/guardian/vault-watch?vault=0x…` removes the
selected watch. The scheduler uses compare-and-set so an in-flight run cannot
restore a removed watch or overwrite a new baseline.

Every check compares a later observation against the approved baseline. A material
difference is marked REVIEW, incomplete or mismatched data is not comparable,
and source failure is unavailable. No vault alert, trade or transfer is sent in
this stage. The Holder Center registration UI and outbound vault alerts are
subsequent work.

## Network market watches

A separate protected operator endpoint, `/api/guardian/network-watch`, supports up
to three Morpho targets total across Arc (5042), Base (8453), Ethereum (1), and
Robinhood Chain (4663). Existing
Arc research approvals and lending policy are not broadened implicitly.

Register with POST JSON containing numeric `chainId`, `marketId`,
`approveBaseline: true`, and `limits: {minLiquidityUsd: 1000, maxUtilizationPct: 80}`.
The existing operator bearer token is required. The server captures its own
complete, listed baseline and records approval to watch; this is not a transaction
approval. GET returns the registrations and latest sealed receipts. DELETE requires
both `chainId` and `marketId` query parameters.

The scheduler queries each exact market on its registered chain, independently of
the discovery ranking and listing filter. Identity includes network, protocol and
market hash. Below-minimum liquidity, above-maximum utilization, changed asset
identity or removal from the listed set requires REVIEW. Missing metrics are
INCOMPLETE; a failed or mismatched observation is UNAVAILABLE, not proof that a
market disappeared. WITHIN_LIMITS describes these bounded checks only.

Comparisons are indexed API snapshots with retrieval timestamps, not independent
RPC verification or proof of withdrawability. No new automatic action or outbound
notification is enabled. These network watches are operator-managed in this stage;
Holder Center registration and notification subscriptions remain subsequent work.
A compare-and-set prevents a concurrent run from overwriting registration changes.

## Earn scenario review attention

Strategy Lab's saved Earn source review can be opened in Guardian. This is a dated, local research panel independent of the approved-intent baseline and durable server watchlist. It never registers a watch, sends Telegram, prepares a transaction or authorizes an exit.

Default attention thresholds are a 10% relative liquidity decline and a 1 percentage-point decline in reported APY. Both accept decimal strings from 0 to 100 with up to two decimals. Liquidity comparisons use exact USDC units; APY comparisons use millionths of a percentage point. Changes to limits clear the downloadable result until applied. Inactive vaults, protocol changes, zero liquidity or a captured amount exceeding its liquidity-share cap get high priority. Missing or expired evidence requests new evidence rather than implying a loss or a safe investment. Reviews and available provider timestamps must be no more than five minutes old; provider freshness remains unverified.

Each vault appears once, with references to scenarios A and B and deduplicated findings. Original scenarios remain unchanged. The sealed `cofferhouse.guardian.earn-receipt.v1` artifact retains the source review, limits, evaluation time and disabled delivery/execution flags. Seals establish local consistency, not provider authentication. Refresh reviews manually in Strategy Lab; this panel performs no background monitoring.

## Dated Earn observation history

The Earn attention panel has an explicit record action. It keeps at most ten sealed observations in page memory, oldest first. Navigation preserves history; closing or reloading the page loses it. Download the sealed history before closing. Clearing saved Strategy Lab scenarios does not clear retained evidence; the separate clear-history action removes the local entries. No automatic browser storage, background capture, external delivery, wallet access or execution is added.

Recording re-evaluates the currently selected source review at the current time and keeps a detached copy. A repeated source review cannot extend the history, including after changing limits or returning to the tab. Source-review dates must increase strictly; older and same-time reports are rejected without replacing existing entries. The oldest observation is discarded only after a valid eleventh observation arrives. Retained observations are checked against their sealed source reviews and recomputed at their original evaluation times. Historical dates and limits are never refreshed by exporting.

The last two retained observations are compared per vault and per scenario slot. Both must refer to the same exact scenario receipt IDs and equivalent numeric thresholds; changing A/B baselines or limits prevents comparison. A target absent from one observation and any DATA_GAP finding also prevent comparison. Where comparable, the panel lists newly reported, still reported and no-longer-reported finding codes with A/B references. It does not infer recovery, safety, realized PnL or future return, and does not interpret missing evidence as a cleared warning.

The registered `cofferhouse.guardian.earn-history-receipt.v1` export includes up to ten complete sealed observations, the last comparison, original dates and limits, the retention limit, and disabled delivery/execution flags. The public seals check consistency, not provider or author authentication. Controls and feedback support EN/zh/ja/hi/es.

# Public market integrations: Robinhood Lighter and Meteora Gateway

Implemented November 28, 2026. This is the first implementation selected from the
twenty-repository review. It adds original JavaScript read adapters, not installed
trading frameworks or an autonomous fund. No wallet, private account, signing,
order submission, market-making loop, billing or guaranteed return is enabled.

## What ships

The Holder Center has two additional research panels, with EN/zh/ja/hi/es labels:

* Robinhood Chain / Lighter: explicitly select spot or perpetual derivatives,
  read a bounded active-market catalog, select an exact venue ID, and request a
  book sample. Both catalog and book have sealed JSON downloads. Changing product
  type or market invalidates the previous book. Late responses cannot restore it.
* Solana / Hummingbot Gateway: query an exact public Meteora pool through a
  separately operated read proxy. The pool selected in the existing Meteora scan
  prefills this form without issuing a request. Missing service setup is reported
  as NOT_CONFIGURED; the existing Meteora Data API remains independent and usable.

These are manual reads. The Earn history and existing Guardian watches are not
silently repurposed into scheduled Lighter or DLMM monitoring.

## Lighter Robinhood public data

`GET /api/scout/lighter-robinhood?marketType=spot` defaults to spot. `perp` must
be selected explicitly. The adapter uses only the fixed origin
`https://api.rh.lighter.xyz` and these GET routes:

1. `/api/v1/orderBookDetails`: requires API code 200 and bounded spot/perpetual
   arrays. Product type comes from `market_type`, never a ticker or array position.
   Unsupported products are excluded and counted. Duplicate IDs and malformed
   identities fail closed. Only active, explicitly unfrozen markets enter the
   sample; missing freeze state is not a passing state.
2. `/api/v1/orderBookOrders?market_id=ID&limit=25`: called only when an optional
   `marketId` is supplied and has been revalidated against fresh metadata with the
   requested product type. An omitted/inactive/frozen/mismatched market never
   falls back to another product or the default Lighter deployment.

Catalogs show up to twenty markets ordered by reported 24h quote-token volume,
not expected profit. Missing prices/volumes remain null. IDs remain canonical
uint64 decimal strings; unsafe JSON numeric IDs are rejected. Spot quote labels
come from the reported pair where available; the documented Robinhood perpetual
settlement asset is USDG. This does not establish a USD conversion, mint/contract
identity, shareholder rights or eligibility to trade the instrument.

Order prices and remaining base quantities must be nonnegative decimal strings
with at most eighteen fractional places; prices must be positive. BigInt arithmetic
computes sampled notionals and midpoint spread without binary floating-point
arithmetic. Products/divisions are truncated to eighteen decimal places, not
rounded to a token's executable precision. The sample is at most 25 orders per
side; duplicate order IDs, sorting errors and malformed amounts fail closed.
Empty/one-sided books produce INCOMPLETE_BOOK with null spread. Locked/crossed
books produce INCONSISTENT_BOOK with null spread. Public owner/account IDs are
not retained in CofferHouse output.

Spread is `(best ask - best bid) / midpoint * 10000`, before trading fees, funding,
gas, data costs and slippage. Sampled notional is not full depth, available exit
liquidity, a size-specific fill estimate or a profit forecast. The upstream book
does not supply an authenticated snapshot time; observedAt is local receipt time,
providerAsOf is null and sourceFreshnessVerified is false. Metadata and book are
separate reads, not an atomic snapshot. No account or API trading credentials are
needed or accepted. Metadata responses are limited to 1 MiB; books to 256 KiB,
with one shared ten-second timeout and redirects rejected.

## Gateway setup and boundary

`GET /api/scout/gateway-meteora?pool=PUBLIC_SOLANA_POOL_KEY` accepts only a pool
key. To make the upstream service available, the deployment operator must supply:

* `HUMMINGBOT_READ_ORIGIN`: HTTPS origin of an operator-controlled read proxy,
  without a path, query, credentials, fragment or nonstandard port. Loopback and
  literal IP destinations are rejected.
* `HUMMINGBOT_READ_TOKEN`: a 16–1024 character proxy bearer token without line
  breaks. This is a **read-proxy credential**, not a wallet key or a claim that
  Gateway itself implements this bearer authentication scheme.

The proxy must authenticate the token, trust valid TLS, permit only the required
GET pool-info route and public read parameters, cap requests, and deny wallet,
configuration, quote-execution and transaction-writing routes. Run Gateway without
funded wallets for this research service. Never expose an unrestricted Gateway
server or disable certificate verification to make this adapter work. Service
deployment and its RPC/provider costs remain operator setup; this code does not
create a Gateway server, keys, wallets or a paid hosting subscription.

The only constructed upstream route is
`GET /trading/clmm/pool-info?connector=meteora&network=mainnet-beta&poolAddress=KEY&binCount=10`.
Caller URLs, networks, connectors, authentication headers and methods cannot be
forwarded. Tokens/origins are not returned in responses or evidence. Failures
return a generic error. A missing origin/token produces NOT_CONFIGURED without
any external request. Configured failures are not treated as empty pools or
silently replaced by the existing Meteora API.

Responses are limited to 256 KiB and ten seconds, with redirects denied. Exact
pool identity, distinct valid base/quote mints, active bin and bounded unique bin
rows are checked. Numeric provider values retain their reported precision; these
checks do not independently authenticate onchain state. Missing bins mean
NOT_PROVIDED, not zero liquidity. The active-bin quote/base price is preserved:
it must never be recomputed from whole-vault balances. Whole-pool balances cover
all ranges and bin samples do not establish withdrawal availability, position
fees/PnL, rug protection or token safety. Source data age remains unverified.

## API, evidence and product economics

The public research contract is version 1.6.0 with twelve operations. Public venue read
operations are `readRobinhoodLighterMarkets` and `readGatewayMeteoraPool`.
Capabilities distinguish local setup readiness from upstream availability;
Gateway reports SETUP_REQUIRED when its operator configuration is absent/invalid.
Both endpoints reject writes and unknown/repeated business parameters. Vercel catch-all routing metadata (`path` and `endpoint`) is accepted only when it matches the routed operation, and is never forwarded upstream. Responses use
Cache-Control: no-store. No CofferHouse billing is enabled.

Registered artifacts:

* `cofferhouse.robinhood.lighter-receipt.v1`
* `cofferhouse.solana.gateway-pool-receipt.v1`

Downloads preserve the observations and disabled execution flags. Public SHA-256
seals check consistency, not provider authentication. This release is a data
foundation for later monitoring subscriptions or research APIs; it does not
demonstrate customer demand, investment profitability, paid access or measured
unit economics. Catalog requests use one provider read; book requests use two;
configured Gateway requests use one proxy read plus its underlying RPC work.
No LLM call is needed for any of these computations.

## Repository reuse and remaining selection

| Candidate | Decision in this release |
|---|---|
| Hummingbot/Gateway | Implement the documented pool-info contract through a read-only adapter. Full bot runtime and LP order execution remain uninstalled. |
| NautilusTrader | Use its Lighter integration documentation to distinguish deployments and product IDs. Implement an original public API adapter; do not copy or install LGPL execution code. |
| CCXT | Keep as a future option for additional exchanges. A fixed Lighter read does not require another generic dependency. |
| Freqtrade / Jesse | Later choose one research engine after specifying a strategy, historical data, full costs and out-of-sample validation. Neither is installed. |
| TradingAgents / Vibe-Trading | Later evaluate sourced reporting with a measured model/data budget. They are not order authorities. |
| OpenBB / Qlib / RD-Agent / Kronos | Subsequent research tasks, not bundled into the public web app. Data and model terms remain separate from code licenses. |
| vectorbt / ArcticDB / competition code | Do not copy into a commercial product without resolving exact version/use/license conditions. |

## Sources checked

* [NautilusTrader Lighter integration](https://nautilustrader.io/docs/latest/integrations/lighter/): public market reads, deployment isolation, product types, and order-book aggregation. GitHub documentation blob reviewed: `66544e27de896d5fc8ef14fca3aa145a0d971708`.
* [Gateway README](https://github.com/hummingbot/gateway/blob/main/README.md): unified `/trading/clmm` routes and server setup. README blob reviewed: `b21f595bbccade612f33bb27e91830a714f0c9d3`.
* [Gateway CLMM schema](https://github.com/hummingbot/gateway/blob/main/src/schemas/clmm-schema.ts): price versus reserves, binCount and pool response fields. Blob reviewed: `d13d9d9a0556bd9f0eaa416fa1fa4ab10d202536`.
* [Meteora pool-info reader](https://github.com/hummingbot/gateway/blob/main/src/connectors/meteora/clmm-routes/poolInfo.ts), blob `b26675356b21bc344b17297c0324d76037e58043`.
* Direct public GET responses from Robinhood Lighter market metadata and a spot
  book were inspected on November 28. This verifies a response at that time, not
  ongoing availability, provider authenticity or a contractual data SLA.

Tests cover product/target isolation, decimal math, missing and malformed data,
book limits/order consistency, HTTP/TLS configuration boundaries, no upstream
calls on invalid input or missing setup, redirection/byte limits, token redaction,
receipt integrity, routing and capability readiness. Browser acceptance covers
downloads, late responses after a type change, service absence/failure, clearing
stale evidence, five languages and desktop/mobile layout using synthetic fixtures.

## Local spot size review (November 29, 2026)

New book observations also retain sanitized, aggregated price levels as `{price, base}` per side. Orders at the same price are combined with exact decimal arithmetic. The original sampled/active order counts and summary notionals remain available; public order IDs and account identifiers are not retained. This is an additive response field, not an additional upstream request or an assertion of full depth. Older downloaded books without levels must be refreshed before size modeling.

The Holder Center can locally walk those levels for an explicitly entered buy or sell base quantity. Inputs start blank except the side selector; fees and extra costs are optional decimal-string assumptions in basis points and provider quote units. Blank costs stay unknown. Explicit zeros are allowed as assumptions, not treated as verified venue rates.

The calculation verifies the source receipt seal, exact spot identity and disabled-execution/unverified-data flags, checks a two-sided non-crossed book and recomputes summaries from the retained levels. Local book age must be between zero and 60 seconds when evaluating; this does not authenticate upstream data age. Perpetuals are excluded because contract multipliers/units are not validated. Inputs reject negative, scientific-notation, numeric-coercion, nonfinite and over-precision amounts.

The output reports requested/covered/uncovered base amounts, levels used, covered-sample notional, weighted average price and impact relative to the best same-side price. It never extrapolates beyond the observed sample. A partial sample cannot produce a modeled full trade fee or total quote amount. With full coverage and both cost assumptions entered, buys add the modeled fee and other costs; sells subtract them and preserve negative proceeds when costs exceed the proceeds. This is cash outlay/proceeds, not investment profit.

Arithmetic uses BigInt at eighteen decimal places: buy notional/average and all modeled fees round up; sell notional/average round down. Outputs are not rounded to actual executable venue lot/tick precision. Fee assumptions are not verified against venue rules; balances, minimum size, lot size, token/issuer rights, settlement and later queue changes are not checked. The result does not authorize a trade, validate a strategy or guarantee a fill.

Editing any modeled input invalidates its export. Refreshing the book clears the result; changing product/market or refreshing the catalog also resets assumptions to avoid carrying a size across assets. Late source responses retain the existing generation guard. The model makes no API or LLM calls. Its sealed `cofferhouse.robinhood.lighter-size-receipt.v1` export includes the original book receipt, assumptions, evaluation date, coverage, modeled quantities and disabled execution flags. A downloaded result stays a dated model and is not a fresh quote.

Tests cover depth aggregation, partial fills, buy/sell math, unknown versus explicit-zero costs, conservative rounding, negative proceeds, source/timestamp/identity consistency and tampering. Browser acceptance checks input invalidation, downloadable results, local-only evaluation, refresh invalidation, derivative exclusion and five-language desktop/mobile layout.


## Lighter spot size HTTP research

`POST /api/strategy/lighter-size` accepts `{sourceBook, assumptions}`. `sourceBook` is the full `cofferhouse.robinhood.lighter-receipt.v1` source artifact (the public book GET returns an observation; use `createPublicVenueReceipt(observation)` from `packages/evidence/index.js` to seal it). The receipt timestamp must match its observation and be no more than 60 seconds old by the server clock, with no future timestamp. Refresh stale books. Caller seals verify consistency only, never source authenticity.

All four assumption fields are required strings: `side` (`buy` or `sell`), `baseAmount` (positive, up to 1e12), `takerFeeBps` (0..10000 or blank for unknown), and `extraCostsQuote` (0..1e18 or blank for unknown). Decimal strings use at most 18 fractional digits, no exponent notation or leading zeros. Example assumptions: `{"side":"buy","baseAmount":"2","takerFeeBps":"10","extraCostsQuote":"1"}`. Costs are manual assumptions, not verified venue fees. Zero costs must be entered explicitly.

Success returns `{ok:true, receipt}`; `receipt.review` reports sampled coverage, notional, average, impact and nullable modeled fee/total. Partial coverage or missing costs suppresses the full total. Buys model outlay; sells model proceeds (which may be negative after costs). No full-book, fill, token-rights, provider freshness or profitability claim. Perpetuals, inconsistent/empty books, stale or altered receipts fail closed. HTTP 400 is an invalid input; 405 is an unsupported method.

Requests accept JSON only (100,000 UTF-8 bytes maximum; receipt also limited to 80,000 characters). Unknown root/assumption fields, caller clock overrides, query parameters, prototype keys and excessively nested evidence are rejected. The response is `no-store`. This endpoint makes no provider calls and does not persist the request or execute orders. Holder Center continues to run the same arithmetic locally; sending the source evidence to CofferHouse is only needed for HTTP integration.

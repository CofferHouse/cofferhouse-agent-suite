# Arc App Kits in CofferHouse

## Gateway — Holder Center

[Gateway coverage and balance research](GATEWAY_READ_ONLY.md) queries the mainnet
API for supported source networks and confirmed deposits per asset. USDC, EURC
and cirBTC remain separate. No funding action is enabled and the CCTP observer is
unchanged. This uses direct Gateway API reads, not a new SDK execution adapter.

CofferHouse uses Circle's official Arc App Kit SDK as an integration layer rather than recreating protocol-specific flows.

## Earn Kit — Opportunities

[Morpho allocation inspection](MORPHO_VAULT_EXPOSURE.md) adds a read-only detail
panel and sealed evidence export. Mixed index blocks and unreconciled allocations
are reported as partial; this does not implement recursive exposure or execution.

Earn candidates that clear the visible Opportunity limits now feed a dedicated Strategy Lab branch. The branch uses the shared capital, reserve, diversification and concentration bounds, but it preserves Arc Earn vault evidence separately from direct Morpho market evidence. It never merges the two datasets or counts an apparent underlying exposure twice. Its sealed receipt records the official source, vault identity, modeled amount, observed APY, sizing cap, warnings and human-review conditions.

## Onramp Kit — Holder Center

Holder Center now exposes a protected Onramp readiness flow. The public `GET /api/app-kits/onramp` route reports only whether the required server gates exist. Session minting uses `POST` and currently requires the operator bearer gate in addition to a valid connected Arc destination. The Circle API key and referrer domain never enter the browser bundle. A created session is short-lived and opens Circle's hosted flow; it does not itself purchase, deposit or invest funds.

Production holder access must replace the temporary operator demo gate with authenticated membership sessions. The destination wallet must be bound to that authenticated holder before a Circle session is minted.

## Product signals from the Arc ecosystem

- **Embedded wallets:** 1shot demonstrates the product path from passkey-controlled wallet to fiat-funded USDC and scoped permissions. CofferHouse treats this as a UX reference, not a dependency or custody claim.
- **Institutional RWA:** Centrifuge's Arc deployment introduces ERC-4626 exposures to tokenized Treasuries, AAA CLOs and high-yield corporate credit. A future RWA Opportunity adapter must preserve asset class, issuer, NAV oracle, liquidity and transfer restrictions separately from lending-vault evidence.
- **Borrow lifecycle:** Borrow Kit provides market discovery, collateral sizing, quote-time health factor, atomic wallet actions and ongoing health bands. Action Center will own quote review; Guardian will own post-origination health monitoring. No write is enabled until wallet, quote freshness and human approval are independently verified.
- **Stablecoin-native account experience:** Pulsar shows how Arc can support USDC/EURC balances, swaps, transfers and cross-border account flows with USDC-denominated gas and deterministic settlement. This informs a future Holder Center money room; it is not a current CofferHouse transfer or custody capability.
- **Trading venue expansion:** Extended has announced an Arc settlement migration for the week of 19 October 2026. It is therefore a roadmap candidate for DEX/perpetual-market observation after the deployment is live and independently verified, not a source used by the current release.

## Borrow Kit — Action Center

Action Center now discovers official Arc cirBTC/USDC markets through Borrow Kit and requests `getRequiredCollateral` sizing for a user-selected USDC amount and target health factor. The result preserves market liquidity, utilization, LLTV, variable borrow APY, required cirBTC, resulting health factor, Borrow Kit risk band and liquidation price. Utilization at or above 95% is elevated as a visible review condition.

Each preview can be downloaded as a sealed `cofferhouse.arc-app-kits.borrow-preview-receipt.v1` document. The receipt explicitly records that no wallet adapter, token approval, calldata, signature, loan or transaction was created. Future wallet execution must re-fetch the market and a fresh actionable quote, pass the single human gate and reconcile any submitted result before retrying.

- `/api/app-kits/earn` performs read-only Arc mainnet vault discovery.
- Opportunity Agent displays observed APY, available liquidity, protocol, asset and liquidity status.
- Discovery works without an API key at a shared rate limit. `CIRCLE_API_KEY` is recommended for production and must remain server-side.
- No deposit or withdrawal is prepared by this release.

## Onramp Kit — Holder Center

- Holder Center exposes the intended funding step and its requirements.
- Production activation requires a Circle API key, a server-created 30-minute session, destination wallet, allowed referrer domain, applicable KYC/KYB and an eligible jurisdiction/payment method.
- CofferHouse never places the Circle API key in browser code.

## Borrow Kit — Action Center

- Action Center identifies Borrow Kit as the future execution adapter for cirBTC-collateralized USDC loans.
- Current behavior remains simulation and auditable intent only.
- Real origination stays disabled until wallet atomic batching, fresh collateral/health evidence, human approval and explicit wallet signature are implemented and tested.

## Arc stablecoin accounting and funding candidates

- **Arc USDC accounting.** The native RPC balance uses 18 decimals and the USDC ERC-20 balance uses six decimals. They expose the same funds. Portfolio totals should count that balance once, and Arc action previews should reserve estimated gas from the same balance in native units before rounding spendable USDC down to six decimals. For new Arc USDC movement indexing, use the documented 18-decimal system emitter and avoid counting the additional six-decimal ERC-20 log as a separate payment. Track gas independently because gas deductions do not emit those transfer events. [Stablecoin native model](https://docs.arc.io/arc/concepts/stablecoin-native-model) · [Arc developer docs](https://docs.arc.io/)
- **MoneyGram Ramps.** The MoneyGram Wallet FAQ describes consumer cash-in and cash-out. Its partner developer portal documents Solana and Stellar. For a Mexico pilot, investigate Solana first because it is already a CofferHouse target. Verify the specific corridor, both directions, eligibility, identity checks, fees, FX, limits and sandbox access before exposing a funding route. Arc settlement, any cross-chain leg and cash pickup each need their own confirmation and status. Keep Circle's existing Onramp readiness flow as the current Holder Center funding workstream. [MoneyGram Wallet FAQ](https://www.moneygram.com/us/en/help-center/faq/services/moneygram-wallet) · [MoneyGram Ramps developer portal](https://xramps.moneygram.com/ops/developer)
- **Arc Studio testnet pilot.** Reuse the office-hours approach to prototype one USDC payment preview for Action Center on Arc Testnet. Show destination, amount, estimated gas in USDC and balance after the estimate. Use verified network and token configuration, and add Chainlink, Uniswap or Morpho only if the selected workflow actually needs them. Keep testnet receipts distinguishable from mainnet evidence. [Arc Studio office hours](https://community.arc.io/public/videos/event-replay-technical-office-hours-building-with-onchain-skills-in-arc-studio-2026-12-10) · [Arc Network](https://www.arc.io/network)

## Safety boundary

Installing an SDK does not grant execution authority. CofferHouse keeps discovery, research, approval and transaction submission as separate stages. No browser-visible API key, custody, silent signature or automatic transaction is introduced.

Official documentation:

- https://docs.arc.io/app-kit
- https://docs.arc.io/app-kit/earn
- https://docs.arc.io/app-kit/onramp
- https://docs.arc.io/app-kit/borrow

Ecosystem references reviewed 8 October 2026:

- https://www.arc.io/blog/let-your-users-borrow-usdc-against-their-crypto-assets-with-borrow-kit
- https://www.arc.io/blog/how-pulsar-is-building-a-cross-border-money-experience-with-arc
- https://community.arc.io/home/blogs/extended-is-coming-to-arc-2026-10-08
- https://community.arc.io/home/blogs/how-earn-kit-helps-arc-apps-connect-usdc-to-morpho-vaults-2026-10-08

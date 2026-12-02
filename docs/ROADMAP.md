# Roadmap

CofferHouse uses readiness checks instead of artificial dates. The following phases describe intended order, not promises.

## Phase 0 — Foundation

- Public repository and product specification
- CofferHouse website and public documentation
- Arc House and builder-program participation
- Final asset and collection review
- Security and disclosure framework

## Phase 1 — Scout: Read and Explain

- First Arc market adapter
- Normalized market schema
- Transparent policy engine
- Explainable risk report
- Public MVP deployment
- Bounded all-market scan and ranking
- Downloadable deterministic Scout Receipts

## Phase 2 — Scout: Monitor and Simulate

- Market monitoring
- Consecutive-scan material change detection (MVP implemented)
- Change alerts (configurable browser-local MVP implemented)
- Historical observations (browser-local MVP implemented)
- Read-only borrow simulation (MVP implemented)
- User-defined monitoring limits (MVP implemented)
- Session-scoped autonomous agent loop (implemented)
- Server-scheduled runtime and durable shared memory (implementation complete; deployment credentials required)
- Outbound alert delivery with deterministic deduplication (implementation complete; webhook required)
- Bounded Gemini incident analysis with deterministic fallback (implementation complete; API key optional)
- SHA-256 tamper-evident Scout and simulation receipts (implemented)
- Optional Arc mainnet receipt-hash anchoring
- Protected operator acknowledgment with durable audit history (implemented)
- Explicit six-step server execution trace (implemented)
- Retryable provider recovery and public readiness endpoint (implemented)
- Independent Arc RPC contract-code verification (implemented; RPC credential required)

## Phase 3 — Bounded Tools

- Explicit wallet permissions
- DCA, monitoring and research tools
- Transaction previews
- Allowlisted contracts and assets
- Member testing with controlled balances

## Phase 4 — Agent Workshop

- Agent Hub and shared capability catalog (implemented)
- Opportunity Agent with browser-local research limits and verifiable receipts (implemented)
- Strategy Lab evidence handoff and verifiable allocation proposal (implemented)
- DEX Pool Scanner watchlist, indexed Arc discovery, pool-specific risk evidence and sealed receipts (implemented)
- Protected official Uniswap Arc route quote adapter with server-side key and safe unconfigured state (implemented)
- Expand quote normalization as Uniswap exposes route-specific price impact and fee fields (ongoing)
- Separate Opportunity and Strategy modes for lending and DEX pools (implemented)
- Action Center readable intents, single informed approval and sealed non-execution receipt (implemented)
- Guardian baseline monitoring for approved research intents (implemented)
- Automation permission sandbox with exact allowlists, caps, expiry, pause and revocation (implemented; real permissions remain gated)
- Agent wallet policies
- Audited execution modules
- Performance and failure reporting
- Additional research and DeFi agents

## Phase 5 — The Big Coffer

- Isolated USDC supply and borrowing markets
- Risk dashboard
- Collateral and utilization limits
- Independent security reviews
- Preferential member access subject to final rules

## Phase 6 — House DAO

- Governance proposal and treasury framework
- Progressive decentralization
- Community representation
- Automated operations only after systems are proven and monitored

## Separate ecosystem milestones

Membership collection, ascension, `$COFFERS`, rewards and distribution rules will be documented separately. None of them are required for the Scout MVP.

## Multichain Scout discovery

The read-only Holder Center discovery panel queries Morpho separately for Arc,
Base, Ethereum and Robinhood Chain (4663). It scans at most 20 listed markets per selected network,
ordered by supplied USD, then applies an optional loan-asset symbol or exact
contract address filter. Symbols are labels, not token verification. An empty
result means no match in the scanned slice, not absence on the chain. Missing
metrics remain unknown and unavailable sources are reported separately.

Each result has a network/protocol/market identity. Listed markets are not
approved by CofferHouse. Provider-reported APY excludes any independent estimate
of gas or net returns and is not a recommendation. These observations do not enter
the Arc-only Action Center, scheduled Guardian watches, or policy engine.

Solana uses a [separate Jupiter Earn panel](SOLANA_LEND_RESEARCH.md) because its
mint identifiers and provider metrics differ from the Morpho results. It needs
a server-side Jupiter key to return live observations.

Next: reusable risk preferences, per-network source validation for watches, and
independent verification of any future Robinhood Chain DEX pool adapter.

## Current delivery order — 2026-11-30

Keep product controls aligned with implementation; preview controls do not grant paid access or prove membership. The Holder Center links this roadmap and shows the local AI control scope.

| Area | Implemented now | Remaining activation/integration |
| --- | --- | --- |
| Multichain research | Bounded Arc, Solana, Base, Ethereum and Robinhood observations; evidence; explicit unknowns | Provider configuration, per-network validation and reusable risk preferences |
| Liquidity/strategy | Meteora history/cashflow references, paper scenarios; Robinhood spot size model and HTTP research API | Cost reconciliation, reliable position monitoring and quality benchmarks; no profit guarantee |
| Guardian | Earn attention/history and existing monitoring controls | Production alert/identity configuration and explicit holder subscriptions |
| Holder experience | Five languages, local research controls, AI budget rehearsals and source-bound artifacts | Verified ownership/entitlements, server-enforced holder spending and account isolation |
| AI operating costs | CofferHouse model selector, shared budget engine, durable operator estimates and explicit setup status | Verified holder authorization, renewal/reconciliation and metered direct inference |
| Public venue infrastructure | Lighter spot/perpetual market reads and a separate spot-only size model | Operator-hosted Hummingbot Gateway read proxy for Meteora |
| Distribution/B2A | Public read-only API with twelve research operations | Validate paid-report demand, terms and pricing before paid distribution |
| Financial execution | Bounded previews and existing permission gates | Independent reviews, explicit scopes/allowlists and verified user approval before live actions |

Do not fund AI by automatically placing holder capital in vaults or borrowing against tokenized stocks. Do not mix AI credit costs with investment capital, NFT rewards, gas or actual portfolio return. NFT/ascension/rewards work remains a separate milestone rather than a dependency of public research.

Detailed delivered behavior, operator configuration and remaining gates: [AI controls](AI_AGENT_CONTROLS.md). References evaluated earlier (quant research engines, data adapters, agent payments and distribution tools) remain candidates subject to data rights, licensing, measured benefit and integration readiness; they are not all installed or live.

## Current delivery checkpoints

| Track | Verified progress | Next check |
| --- | --- | --- |
| Holder Center and Scout | Native model selection and simulated AI budgets landed in #54. Arc wallet balances and a Morpho deposit worked in the #55 Preview. | Reconcile the sampled Morpho debt by market and source block. Verify the wallet connection and House navigation before live rollout. |
| Agent tool evaluation | #56 adds a local paired benchmark for Scout with and without an extra data tool. | Run a real benchmark using independently verified positions. Meter costs before evaluating paid tool access. |
| Memberships and rewards | The contracts repo tracks the existing collection and the rewards rehearsal. | Verify membership and levels directly onchain in Holder Center. Reconcile the recorded rewards claim before activation. |
| Guardian and network coverage | Circle Gateway retains a distinct view. Scout has read-only market tools. | Validate Telegram delivery and Meteora data in their own release tracks. Extend coverage only after each network's source checks pass. |
| The Big Coffer | Treasury prototype and partial exit rehearsals are tracked in the vault repository. | Verify full exits and Arc integration before independent review and any allocation. |

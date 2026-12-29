import assert from "node:assert/strict";
import test from "node:test";
import { createX402ReservationStore } from "../server/_x402-reservations.js";

const purchaseId = "scout-testnet-quote-1";
const spendLimit = 10_000n; // 0.01 USDC in this fixture's six-decimal units.
const terms = { network: "eip155:5042002", scheme: "exact", amount: "10000" };

function fixture({ quoted = terms, hideStatus = false } = {}) {
  let quoteAvailable = true;
  const purchases = new Map();
  let authorizations = 0;
  let settlements = 0;
  return {
    get counts() { return { authorizations, settlements }; },
    stopQuoting: () => { quoteAvailable = false; },
    quote: async () => {
      if (!quoteAvailable) throw new Error("Quote unavailable");
      return { status: 402, terms: quoted };
    },
    authorize: async () => {
      authorizations++;
      return "simulated-authorization";
    },
    purchase: async (id, authorization) => {
      assert.equal(authorization, "simulated-authorization");
      assert.equal(id, purchaseId);
      settlements++;
      purchases.set(id, { state: "settled", amount: quoted.amount, network: quoted.network });
      throw new Error("Simulated response lost after settlement");
    },
    status: async id => hideStatus ? null : purchases.get(id),
    retrieve: async id => {
      assert.ok(purchases.has(id));
      return { purchaseId: id, evidence: "simulated research response" };
    }
  };
}

async function runPilot(provider, journal) {
  const store = createX402ReservationStore({
    read: async key => journal.get(key),
    compareAndSet: async (key, expected, next) => {
      assert.equal(expected, null);
      if (journal.has(key)) return false;
      journal.set(key, next);
      return true;
    }
  });
  let entry = await store.get(purchaseId);
  if (!entry) {
    const quote = await provider.quote();
    const { network, amount, scheme } = quote.terms;
    if (quote.status !== 402 || network !== terms.network || scheme !== terms.scheme ||
        !/^[1-9]\d{0,5}$/.test(amount) || BigInt(amount) > spendLimit) return { status: "quote-rejected" };
    const claim = await store.reserve(purchaseId, { network, amount, scheme });
    entry = claim.reservation;
    if (claim.acquired) {
      const authorization = await provider.authorize();
      try {
        await provider.purchase(purchaseId, authorization);
      } catch {
        // A timeout says nothing about whether funds moved.
      }
    }
  }

  const receipt = await provider.status(purchaseId);
  if (receipt?.state !== "settled" || receipt.network !== entry.terms.network || receipt.amount !== entry.terms.amount) {
    return { status: "needs-reconciliation" };
  }
  const resource = await provider.retrieve(purchaseId);
  assert.equal(resource.purchaseId, purchaseId);
  return { status: "delivered", resource };
}

test("x402 pilot recovers a lost response without another authorization or settlement", async () => {
  const provider = fixture();
  const journal = new Map();
  assert.equal((await runPilot(provider, journal)).status, "delivered");
  provider.stopQuoting();
  assert.equal((await runPilot(provider, journal)).status, "delivered");
  assert.deepEqual(provider.counts, { authorizations: 1, settlements: 1 });
});

test("x402 pilot keeps an unknown settlement reserved across retries", async () => {
  const provider = fixture({ hideStatus: true });
  const journal = new Map();
  for (let attempt = 0; attempt < 2; attempt++) {
    assert.equal((await runPilot(provider, journal)).status, "needs-reconciliation");
  }
  assert.deepEqual(provider.counts, { authorizations: 1, settlements: 1 });
});

test("x402 pilot rejects a quote above the spending limit and a mismatched network", async () => {
  for (const quoted of [{ ...terms, amount: "10001" }, { ...terms, network: "eip155:8453" }]) {
    const provider = fixture({ quoted });
    assert.equal((await runPilot(provider, new Map())).status, "quote-rejected");
    assert.deepEqual(provider.counts, { authorizations: 0, settlements: 0 });
  }
});

test("x402 pilot shares one reservation across simultaneous retries", async () => {
  const provider = fixture();
  const journal = new Map();
  const attempts = await Promise.all(
    Array.from({ length: 5 }, () => runPilot(provider, journal))
  );
  assert.ok(attempts.some(attempt => attempt.status === "delivered"));
  assert.ok(attempts.every(attempt => ["delivered", "needs-reconciliation"].includes(attempt.status)));
  assert.equal((await runPilot(provider, journal)).status, "delivered");
  assert.deepEqual(provider.counts, { authorizations: 1, settlements: 1 });
});

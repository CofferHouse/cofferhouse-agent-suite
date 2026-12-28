import assert from "node:assert/strict";
import test from "node:test";
import { createX402ReservationStore } from "../server/_x402-reservations.js";

test("independent workers share a single x402 reservation", async () => {
  const entries = new Map();
  const backend = {
    read: async key => entries.get(key),
    compareAndSet: async (key, expected, next) => {
      assert.equal(expected, null);
      if (entries.has(key)) return false;
      entries.set(key, next);
      return true;
    }
  };
  const terms = { network: "eip155:5042002", amount: "1000" };
  const results = await Promise.all(Array.from({ length: 5 }, () =>
    createX402ReservationStore(backend).reserve("purchase-1", terms)
  ));
  assert.equal(results.filter(result => result.acquired).length, 1);
  assert.deepEqual(results.at(-1).reservation, { state: "reserved", terms });
  const restarted = createX402ReservationStore(backend);
  assert.deepEqual(await restarted.reserve("purchase-1", { ...terms, amount: "2000" }), {
    acquired: false, reservation: { state: "reserved", terms }
  });
});

test("x402 reservation fails if storage cannot establish an owner", async () => {
  const store = createX402ReservationStore({ read: async () => null, compareAndSet: async () => false });
  await assert.rejects(store.reserve("purchase-1", {}), /could not be reconciled/);
});

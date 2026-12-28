import { compareAndSetJson, getJson } from "./_redis.js";

export function createX402ReservationStore({ read = getJson, compareAndSet = compareAndSetJson } = {}) {
  return {
    async reserve(purchaseId, terms) {
      if (typeof purchaseId !== "string" || !/^[A-Za-z0-9_-]{1,100}$/.test(purchaseId)) {
        throw new Error("Invalid x402 purchase identifier");
      }
      const key = `cofferhouse:scout:x402-reservation:v1:${purchaseId}`;
      const reservation = { state: "reserved", terms };
      if (await compareAndSet(key, null, reservation)) return { acquired: true, reservation };

      const existing = await read(key);
      if (!existing) throw new Error("The x402 reservation could not be reconciled");
      return { acquired: false, reservation: existing };
    }
  };
}

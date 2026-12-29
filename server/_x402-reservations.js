import { compareAndSetJson, getJson } from "./_redis.js";

function reservationKey(purchaseId) {
  if (typeof purchaseId !== "string" || !/^[A-Za-z0-9_-]{1,100}$/.test(purchaseId)) {
    throw new Error("Invalid x402 purchase identifier");
  }
  return `cofferhouse:scout:x402-reservation:v1:${purchaseId}`;
}

export function createX402ReservationStore({ read = getJson, compareAndSet = compareAndSetJson } = {}) {
  return {
    get(purchaseId) {
      return read(reservationKey(purchaseId));
    },
    async reserve(purchaseId, terms) {
      const key = reservationKey(purchaseId);
      const reservation = { state: "reserved", terms };
      if (await compareAndSet(key, null, reservation)) return { acquired: true, reservation };

      const existing = await read(key);
      if (!existing) throw new Error("The x402 reservation could not be reconciled");
      return { acquired: false, reservation: existing };
    }
  };
}

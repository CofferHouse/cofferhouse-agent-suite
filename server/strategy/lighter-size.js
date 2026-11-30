import { createLighterSizeReceipt } from '../../packages/evidence/lighter-size-receipt.js';
import { publicVenueQuery } from '../scout/public-query.js';

export const LIGHTER_SIZE_BODY_LIMIT = 100_000;
const fields = ['side', 'baseAmount', 'takerFeeBps', 'extraCostsQuote'];
const exact = (value, keys) => value && Object.getPrototypeOf(value) === Object.prototype &&
  Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));

// Bound the parsed tree before hashing/cloning caller evidence. No custom objects,
// cycles, getters, prototype keys or caller-controlled evaluation clock.
function boundedTree(value) {
  const seen = new WeakSet();
  let nodes = 0;
  function walk(item, depth = 0) {
    if (++nodes > 2000 || depth > 16) throw Error();
    if (item === null || typeof item === 'boolean') return;
    if (typeof item === 'string') { if (item.length > 80_000) throw Error(); return; }
    if (typeof item === 'number' && Number.isFinite(item)) return;
    if (typeof item !== 'object' || seen.has(item)) throw Error();
    seen.add(item);
    if (Array.isArray(item) ? item.length > 100 : Object.getPrototypeOf(item) !== Object.prototype) throw Error();
    for (const [key, descriptor] of Object.entries(Object.getOwnPropertyDescriptors(item))) {
      if (['__proto__', 'prototype', 'constructor'].includes(key) || !Object.hasOwn(descriptor, 'value')) throw Error();
      if (Array.isArray(item) && key === 'length') continue;
      walk(descriptor.value, depth + 1);
    }
  }
  walk(value);
  if (Buffer.byteLength(JSON.stringify(value), 'utf8') > LIGHTER_SIZE_BODY_LIMIT) throw Error();
  return value;
}

async function readInput(request) {
  const contentType = request.headers?.['content-type'];
  if (contentType && !/^application\/json(?:\s*;|$)/i.test(contentType)) throw Error();
  let input = request.body;
  if (input === undefined && request[Symbol.asyncIterator]) {
    const chunks = []; let bytes = 0;
    for await (const chunk of request) {
      const buffer = Buffer.from(chunk);
      if ((bytes += buffer.length) > LIGHTER_SIZE_BODY_LIMIT) throw Error();
      chunks.push(buffer);
    }
    input = Buffer.concat(chunks);
  }
  if (typeof input === 'string' || Buffer.isBuffer(input) || input instanceof Uint8Array) {
    const raw = typeof input === 'string' ? Buffer.from(input, 'utf8') : input;
    if (raw.byteLength > LIGHTER_SIZE_BODY_LIMIT) throw Error();
    input = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(raw));
  }
  boundedTree(input);
  if (!exact(input, ['sourceBook', 'assumptions']) || !exact(input.assumptions, fields) ||
      fields.some(key => typeof input.assumptions[key] !== 'string' || input.assumptions[key].length > 49)) throw Error();
  return input;
}

export function createLighterSizeHandler({ now = Date.now } = {}) {
  return async function handler(request, response) {
    response.setHeader('Cache-Control', 'no-store');
    if (request.method !== 'POST') {
      response.setHeader('Allow', 'POST');
      return response.status(405).json({ ok: false, error: 'Method not allowed' });
    }
    try {
      publicVenueQuery(request.url ?? '/api/strategy/lighter-size', 'strategy/lighter-size', []);
      const input = await readInput(request);
      const receipt = createLighterSizeReceipt(input.sourceBook, input.assumptions, { now: now() });
      return response.status(200).json({ ok: true, receipt });
    } catch {
      return response.status(400).json({ ok: false, error: 'Invalid size assumptions or recent consistent spot book receipt required' });
    }
  };
}
export default createLighterSizeHandler();

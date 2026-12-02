import { readBoundedPublicJson } from '../../packages/arc-data/public-json.js';
import { compareAndSetJson, durableStoreConfigured, getJson, setJsonIfAbsent } from '../_redis.js';
import { publicVenueQuery } from '../scout/public-query.js';

const quotaKey = 'cofferhouse:zerion:portfolio-quota:v1';
const addressPattern = /^0x[a-f0-9]{40}$/i;
const text = value => typeof value === 'string' && value.trim() ? value.trim().slice(0, 100) : null;

async function reserveLookup(now, limit, onStep) {
  // Keep this preview below both published free-tier limits, across instances.
  onStep('PACE');
  if (!await setJsonIfAbsent(quotaKey + ':pace', 'reserved', 1)) return false;
  for (let attempt = 0; attempt < 4; attempt++) {
    onStep('READ');
    const previous = await getJson(quotaKey);
    const withinLastDay = Number.isFinite(previous?.startedAt) && now - previous.startedAt < 86_400_000;
    const count = withinLastDay ? previous.count : 0;
    if (!Number.isSafeInteger(count) || count < 0 || count >= limit) return false;
    const next = { startedAt: withinLastDay ? previous.startedAt : now, count: count + 1 };
    onStep('WRITE');
    if (await compareAndSetJson(quotaKey, previous, next)) return true;
  }
  return false;
}

const isTrash = row => row?.attributes?.flags?.is_trash === true;

function normalizePosition(row) {
  const a = row?.attributes;
  if (row?.type !== 'positions' || row.relationships?.chain?.data?.id !== 'arc' ||
      !a || isTrash(row)) return null;
  const type = text(a.position_type);
  if (!type) return null;
  const symbol = text(a.fungible_info?.symbol);
  const name = text(a.name);
  if (!symbol && !name) return null;
  const protocol = text(a.application_metadata?.name);
  const quantity = a.quantity?.numeric;
  const marketId = typeof a.market_id === 'string' && /^0x[a-f0-9]{64}$/i.test(a.market_id)
    ? a.market_id.toLowerCase() : null;
  const updatedAt = typeof a.updated_at === 'string' && a.updated_at.length <= 40
    ? Date.parse(a.updated_at) : NaN;
  const sourceBlock = a.updated_at_block;

  return {
    symbol, name, type, protocol, marketId,
    sourceUpdatedAt: Number.isFinite(updatedAt) ? new Date(updatedAt).toISOString() : null,
    sourceBlock: Number.isSafeInteger(sourceBlock) && sourceBlock > 0 ? sourceBlock : null,
    quantity: typeof quantity === 'string' && /^-?\d{1,80}(\.\d{1,80})?$/.test(quantity) ? quantity : null,
    valueUsd: Number.isFinite(a.value) ? a.value : null,
  };
}

export function createArcPortfolioHandler({
  env = process.env, fetcher = globalThis.fetch, now = Date.now,
  configured = durableStoreConfigured, reserve = reserveLookup,
} = {}) {
  return async (request, response) => {
    response.setHeader('Cache-Control', 'no-store');
    const send = (code, status, fields = {}) => response.status(code).json({ status, source: 'Zerion', ...fields });
    if (request.method !== 'GET') return send(405, 'METHOD_NOT_ALLOWED');
    let address;
    try {
      address = publicVenueQuery(request.url ?? '', 'agent/arc-portfolio', ['address']).get('address');
      if (!addressPattern.test(address ?? '')) throw Error('Invalid address');
    } catch { return send(400, 'INVALID_ADDRESS'); }
    const limit = Number(env.ZERION_ARC_DAILY_LIMIT ?? 100);
    if (!Number.isInteger(limit) || limit < 1 || limit > 1500 || env.ZERION_ARC_PORTFOLIO_ENABLED !== 'true' || !env.ZERION_API_KEY || !configured()) {
      return send(503, 'SETUP_REQUIRED');
    }
    let stage = 'QUOTA_STORE';
    let upstreamStatus;
    let quotaStep;
    try {
      if (!await reserve(now(), limit, step => { quotaStep = step; })) return send(429, 'RATE_LIMITED');
      const url = new URL(`https://api.zerion.io/v1/wallets/${address.toLowerCase()}/positions/`);
      url.searchParams.set('filter[chain_ids]', 'arc');
      url.searchParams.set('filter[positions]', 'no_filter');
      url.searchParams.set('currency', 'usd');
      stage = 'PROVIDER_REQUEST';
      const upstream = await fetcher(url, {
        redirect: 'error',
        signal: AbortSignal.timeout(8000),
        headers: { accept: 'application/json', authorization: `Basic ${Buffer.from(env.ZERION_API_KEY + ':').toString('base64')}` },
      });
      upstreamStatus = upstream.status;
      if (upstream.status === 202) return send(202, 'INDEXING');
      if (upstream.status === 429) return send(429, 'RATE_LIMITED');
      if (!upstream.ok) throw Error('Provider rejected request');
      stage = 'PROVIDER_RESPONSE';
      const payload = await readBoundedPublicJson(upstream, 524288);
      if (!Array.isArray(payload?.data)) throw Error('Invalid position response');
      const positions = payload.data.map(normalizePosition).filter(Boolean);
      if (payload.data.length && !positions.length && !payload.data.every(row => isTrash(row))) {
        throw Error('No recognizable Arc positions');
      }
      return send(200, 'OBSERVED', {
        address: address.toLowerCase(),
        checkedAt: new Date(now()).toISOString(),
        partial: Boolean(payload.links?.next) || positions.length > 50 ||
          positions.length !== payload.data.filter(row => !isTrash(row)).length,
        positions: positions.slice(0, 50),
      });
    } catch (error) {
      const diagnostic = { stage };
      if (stage === 'QUOTA_STORE' && quotaStep) {
        diagnostic.quotaStep = quotaStep;
        const match = /^Durable store request failed \(([45]\d{2})\)\.$/.exec(error?.message ?? '');
        if (match) diagnostic.storeStatus = Number(match[1]);
      }
      if (Number.isInteger(upstreamStatus) && upstreamStatus >= 400 && upstreamStatus <= 599) {
        diagnostic.upstreamStatus = upstreamStatus;
      }
      // Expose only fixed categories in preview. Never include exceptions or request data.
      return send(502, 'UNAVAILABLE', env.VERCEL_ENV === 'preview' ? { diagnostic } : {});
    }
  };
}

export default createArcPortfolioHandler();

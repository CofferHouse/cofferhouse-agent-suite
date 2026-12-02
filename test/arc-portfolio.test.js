import assert from 'node:assert/strict';
import test from 'node:test';
import { createArcPortfolioHandler } from '../server/agent/arc-portfolio.js';
import { arcPortfolioHtml } from '../packages/agent-modules/arc-portfolio-view.js';
import { translateHolderText } from '../packages/ui/holder-i18n.js';

const address = '0x' + 'a'.repeat(40);
const url = '/api?endpoint=agent/arc-portfolio&address=' + address;
const env = { ZERION_ARC_PORTFOLIO_ENABLED: 'true', ZERION_API_KEY: 'fixture' };
const response = () => ({
  setHeader() {},
  status(code) { this.code = code; return this; },
  json(body) { this.body = body; return this; },
});
const call = (options, query = url) => createArcPortfolioHandler({
  env, configured: () => true, reserve: async () => true, ...options,
})({ method: 'GET', url: query }, response());

test('Arc portfolio keeps indexed positions separate and never follows upstream pagination', async () => {
  const position = (type, chain = 'arc') => ({
    type: 'positions',
    attributes: { position_type: type, fungible_info: { symbol: 'USDC' }, quantity: { numeric: '1.23' }, value: null, market_id: '0x' + 'c'.repeat(64), updated_at_block: 34286271, updated_at: '2026-12-02T15:30:00Z' },
    relationships: { chain: { data: { id: chain } } },
  });
  let calls = 0;
  const result = await call({ fetcher: async (target, options) => {
    calls++;
    assert.equal(target.origin, 'https://api.zerion.io');
    assert.equal(target.pathname, '/v1/wallets/' + address + '/positions/');
    assert.equal(target.searchParams.get('filter[chain_ids]'), 'arc');
    assert.equal(target.searchParams.get('filter[positions]'), 'no_filter');
    assert.equal(options.redirect, 'error');
    return Response.json({ links: { next: 'https://example.invalid/' }, data: [
      position('wallet'), position('loan'), position('deposit', 'base'),
    ] });
  } });
  assert.equal(calls, 1);
  assert.equal(result.code, 200);
  assert.equal(result.body.partial, true);
  assert.deepEqual(result.body.positions.map(row => row.type), ['wallet', 'loan']);
  assert.equal(result.body.positions[0].valueUsd, null);
  const html = arcPortfolioHtml({ address, observation: result.body }, address);
  assert.match(html, /Wallet balances/);
  assert.match(html, /DeFi debt/);
  assert.match(html, /Position source/);
  assert.match(html, /34286271/);
  assert.equal(result.body.positions[1].sourceUpdatedAt, '2026-12-02T15:30:00.000Z');
  assert.doesNotMatch(arcPortfolioHtml({ address, observation: result.body }, '0x' + 'b'.repeat(40)), /DeFi debt/);
  assert.equal(translateHolderText('My Arc portfolio', 'es'), 'Mi cartera en Arc');
});

test('Arc portfolio distinguishes disabled, quota, indexing and unavailable data', async () => {
  const fetcher = () => assert.fail('Unexpected provider lookup');
  assert.equal((await call({ fetcher, env: {} })).body.status, 'SETUP_REQUIRED');
  assert.equal((await call({ fetcher, reserve: async () => false })).code, 429);
  assert.equal((await call({ fetcher }, url + '&address=' + address)).code, 400);
  assert.equal((await call({ fetcher: async () => new Response(null, { status: 202 }) })).body.status, 'INDEXING');
  assert.equal((await call({ fetcher: async () => Response.json({ data: [{}] }) })).body.status, 'UNAVAILABLE');
});

test('only Preview identifies the failure stage without leaking error details', async () => {
  const preview = { ...env, VERCEL_ENV: 'preview' };
  const storeError = { reserve: async () => { throw Error('private quota detail'); } };
  assert.deepEqual((await call({ ...storeError, env: preview })).body.diagnostic, { stage: 'QUOTA_STORE' });
  assert.equal((await call(storeError)).body.diagnostic, undefined);
  const denied = await call({ env: preview, fetcher: async () => new Response('private provider detail', { status: 401 }) });
  assert.deepEqual(denied.body, {
    status: 'UNAVAILABLE', source: 'Zerion', diagnostic: { stage: 'PROVIDER_REQUEST', upstreamStatus: 401 },
  });
});

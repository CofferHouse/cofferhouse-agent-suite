import assert from 'node:assert/strict';
import { test } from 'node:test';
import { translateHolderText } from '../packages/ui/holder-i18n.js';
import { arcSpendableMicroUsdc, mountArcPortfolio } from '../packages/agent-modules/arc-portfolio-view.js';

test('Arc gas reserve is subtracted from the native USDC balance before rounding', () => {
  const balance = 10_000_000_999_999_999_999n;
  assert.equal(arcSpendableMicroUsdc(balance, 250_001n), 9_749_999n);
  assert.equal(arcSpendableMicroUsdc(999_999_999_999n, 1n), 0n);
  assert.equal(arcSpendableMicroUsdc(1_000_000_000_000n, 1n), 0n);
});

test('Holder Center reads the native balance on Arc through wallet RPC', async () => {
  const address = '0x' + '1'.repeat(40);
  const listeners = new Map();
  const output = { textContent: '' };
  let reserveInput = '0,25';
  const form = {
    isConnected: true,
    querySelector: () => output,
    elements: { namedItem: () => ({ value: reserveInput }) },
    addEventListener: (event, listener) => listeners.set(event, listener),
  };
  const rpcCalls = [];
  let chain = '0x13b2';
  const provider = {
    async request(args) {
      rpcCalls.push(args);
      return args.method === 'eth_chainId' ? chain : '0x8ac7230489e80000';
    },
  };
  mountArcPortfolio({ querySelector: selector => selector === '.arc-gas-reserve' ? form : null }, {}, { address, provider });
  await listeners.get('submit')({ preventDefault() {} });
  assert.deepEqual(rpcCalls, [
    { method: 'eth_chainId' },
    { method: 'eth_getBalance', params: [address, 'latest'] },
    { method: 'eth_chainId' },
  ]);
  assert.match(output.textContent, /Available after reserve: 9\.750000 USDC/);
  reserveInput = '11';
  await listeners.get('submit')({ preventDefault() {} });
  assert.match(output.textContent, /Available after reserve: 0\.000000 USDC\. Missing for gas reserve: 1\.000000 USDC/);
  assert.equal(translateHolderText('Missing for gas reserve: 1.000000 USDC.', 'es'), 'Faltan 1.000000 USDC para cubrir la reserva de gas.');
  rpcCalls.length = 0;
  reserveInput = '1,234.56';
  await listeners.get('submit')({ preventDefault() {} });
  assert.equal(rpcCalls.length, 0);
  assert.match(output.textContent, /Enter a nonnegative USDC reserve/);
  reserveInput = '0.25';
  chain = '0x1';
  rpcCalls.length = 0;
  await listeners.get('submit')({ preventDefault() {} });
  assert.deepEqual(rpcCalls, [{ method: 'eth_chainId' }]);
  assert.match(output.textContent, /Switch your wallet to Arc mainnet/);
});

test('Arc reserve feedback is translated without changing the amounts', () => {
  const result = 'Arc balance: 10.000000 USDC. Gas reserve: 0.250000 USDC. Available after reserve: 9.750000 USDC.';
  assert.equal(translateHolderText(result, 'es'), 'Saldo en Arc: 10.000000 USDC. Reserva para gas: 0.250000 USDC. Disponible después de la reserva: 9.750000 USDC.');
  for (const language of ['zh', 'ja', 'hi']) {
    const translated = translateHolderText(result, language);
    assert.notEqual(translated, result);
    assert.deepEqual(translated.match(/\d+\.\d+/g), ['10.000000', '0.250000', '9.750000']);
  }
});

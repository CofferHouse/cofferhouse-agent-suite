import assert from 'node:assert/strict';
import { test } from 'node:test';
import { arcSpendableMicroUsdc } from '../packages/agent-modules/arc-portfolio-view.js';

test('Arc gas reserve is subtracted from the native USDC balance before rounding', () => {
  const balance = 10_000_000_999_999_999_999n;
  assert.equal(arcSpendableMicroUsdc(balance, 250_001n), 9_749_999n);
  assert.equal(arcSpendableMicroUsdc(999_999_999_999n, 1n), 0n);
  assert.equal(arcSpendableMicroUsdc(1_000_000_000_000n, 1n), 0n);
});

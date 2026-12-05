import test from 'node:test';
import assert from 'node:assert/strict';
import { runScoutToolPair } from '../scripts/run-scout-tool-pair.mjs';

const wallet = "0x0000000000000000000000000000000000000001";
const cycle = { observation: { chainId: 5042, wallet }, decision: { action: 'REVIEW' } };
const zerionObservation = { source: 'Zerion', status: 'OBSERVED', positions: [], address: wallet };

test('Scout pair varies only the extra observation and retains reported usage', async () => {
  const calls = [];
  const result = await runScoutToolPair({ cycle, zerionObservation }, async (input, options) => {
    calls.push(input);
    assert.equal(options.maxOutputTokens, 1024);
    options.onUsage({ total_input_tokens: 12, total_output_tokens: 4 });
    return { source: 'gemini' };
  });
  assert.deepEqual(calls, [cycle, { ...cycle, observation: { ...cycle.observation, arcPortfolio: zerionObservation } }]);
  assert.equal(result.baseline.usage.total_input_tokens, 12);
  assert.equal(result.toolAccess.usage.total_thought_tokens, null);
  for (const { analysisLatencyMs } of [result.baseline, result.toolAccess]) {
    assert.ok(Number.isSafeInteger(analysisLatencyMs) && analysisLatencyMs >= 0);
  }
});

test('Scout pair stops if the first condition falls back to deterministic analysis', async () => {
  let calls = 0;
  await assert.rejects(runScoutToolPair({ cycle, zerionObservation }, async () => {
    calls++;
    return { source: 'deterministic-fallback' };
  }), /pair is incomplete/);
  assert.equal(calls, 1);
});

test('Scout rejects unrelated wallet evidence before invoking either analysis', async () => {
  const unrelated = { ...zerionObservation, address: '0x0000000000000000000000000000000000000002' };
  await assert.rejects(runScoutToolPair({ cycle, zerionObservation: unrelated }, () => {
    assert.fail('Invalid evidence must not reach the model');
  }), /same valid wallet on Arc/);
});

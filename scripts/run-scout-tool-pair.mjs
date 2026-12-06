import { performance } from 'node:perf_hooks';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { analyzeAgentCycle, geminiConfigured } from '../server/_gemini.js';

const maxInputBytes = 16_384;

export async function runScoutToolPair(input, analyze = analyzeAgentCycle) {
  const cycle = input?.cycle;
  const observation = input?.zerionObservation;
  if (!cycle?.observation || typeof cycle.observation !== 'object' ||
      Array.isArray(cycle.observation) || Object.hasOwn(cycle.observation, 'arcPortfolio') ||
      cycle.decision?.action !== 'REVIEW' || observation?.status !== 'OBSERVED' ||
      observation.source !== 'Zerion' || !Array.isArray(observation.positions) ||
      Buffer.byteLength(JSON.stringify(input)) > maxInputBytes) {
    throw Error('Expected a bounded Scout REVIEW cycle and a captured Zerion portfolio observation.');
  }

  const wallet = cycle.observation.wallet;
  if (cycle.observation.chainId !== 5042 || typeof wallet !== 'string' ||
      !/^0x[0-9a-f]{40}$/i.test(wallet) || typeof observation.address !== 'string' ||
      observation.address.toLowerCase() !== wallet.toLowerCase()) {
    throw Error('The pair must reference the same valid wallet on Arc.');
  }

  const results = {};
  for (const [condition, evidence] of [
    ['baseline', cycle.observation],
    ['toolAccess', { ...cycle.observation, arcPortfolio: observation }],
  ]) {
    let usage = null;
    const startedAt = performance.now();
    const analysis = await analyze({ ...cycle, observation: evidence }, {
      maxOutputTokens: 1024,
      onUsage: reported => {
        if (!reported) return;
        usage = Object.fromEntries(['total_input_tokens', 'total_output_tokens', 'total_thought_tokens'].map(key => [
          key, Number.isSafeInteger(reported[key]) && reported[key] >= 0 ? reported[key] : null,
        ]));
      },
    });
    if (analysis.source !== 'gemini') {
      throw Error(`Scout did not return a model result for ${condition}. The pair is incomplete.`);
    }
    const analysisLatencyMs = Math.round(performance.now() - startedAt);
    results[condition] = { analysis, usage, analysisLatencyMs };
  }

  return { model: process.env.GEMINI_MODEL || 'gemini-3.8-flash', ...results };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    if (process.argv.length !== 3) throw Error('Usage: node scripts/run-scout-tool-pair.mjs <captured-case.json>');
    if (!geminiConfigured()) throw Error('GEMINI_API_KEY must be available to the local process.');
    const data = await readFile(process.argv[2], 'utf8');
    if (Buffer.byteLength(data) > maxInputBytes) throw Error('Captured case exceeds 16 KiB.');
    console.log(JSON.stringify(await runScoutToolPair(JSON.parse(data)), null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

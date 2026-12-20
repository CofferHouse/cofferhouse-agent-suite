import { escapeHtml } from '../shared/index.js';
import { ARC_CHAIN_ID } from '../market-schema/index.js';

const arcChainHex = `0x${ARC_CHAIN_ID.toString(16)}`;
const nativeUnitsPerMicroUsdc = 1_000_000_000_000n;

export function arcSpendableMicroUsdc(nativeBalance, reserveMicroUsdc) {
  const remaining = nativeBalance - reserveMicroUsdc * nativeUnitsPerMicroUsdc;
  return remaining > 0n ? remaining / nativeUnitsPerMicroUsdc : 0n;
}

function formatMicroUsdc(amount) {
  const whole = amount / 1_000_000n;
  const fraction = String(amount % 1_000_000n).padStart(6, '0');
  return `${whole}.${fraction}`;
}

function mountArcGasReserve(root, address, provider) {
  const form = root.querySelector('.arc-gas-reserve');
  const output = form?.querySelector('output');
  if (!form || !output) return;

  let revision = 0;
  form.addEventListener('input', () => {
    revision++;
    output.textContent = '';
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const request = ++revision;
    const current = () => form.isConnected && request === revision;
    const reserveInput = form.elements.namedItem('reserve').value.trim().replace(',', '.');
    if (!address || !provider?.request) return;
    if (!/^\d{1,12}(?:\.\d{1,6})?$/.test(reserveInput)) {
      output.textContent = 'Enter a nonnegative USDC reserve with up to six decimal places.';
      return;
    }
    const [whole, fraction = ''] = reserveInput.split('.');
    const reserve = BigInt(whole) * 1_000_000n + BigInt(fraction.padEnd(6, '0'));
    output.textContent = 'Reading the Arc USDC balance…';
    try {
      if (await provider.request({ method: 'eth_chainId' }) !== arcChainHex) {
        if (current()) output.textContent = 'Switch your wallet to Arc mainnet to check this balance.';
        return;
      }
      const raw = await provider.request({ method: 'eth_getBalance', params: [address, 'latest'] });
      const chain = await provider.request({ method: 'eth_chainId' });
      if (!current()) return;
      if (chain !== arcChainHex || typeof raw !== 'string' || !/^0x[0-9a-f]{1,64}$/i.test(raw)) {
        throw new Error('Invalid Arc balance response.');
      }
      const balance = BigInt(raw);
      const balanceMicroUsdc = balance / nativeUnitsPerMicroUsdc;
      const shortfall = reserve - balanceMicroUsdc;
      output.textContent = `Arc balance: ${formatMicroUsdc(balanceMicroUsdc)} USDC. Gas reserve: ${formatMicroUsdc(reserve)} USDC. Available after reserve: ${formatMicroUsdc(arcSpendableMicroUsdc(balance, reserve))} USDC.`;
      if (shortfall > 0n) {
        output.textContent += ` Missing for gas reserve: ${formatMicroUsdc(shortfall)} USDC.`;
      }
    } catch {
      if (current()) output.textContent = 'The Arc USDC balance could not be read. Try again.';
    }
  });
}

const statusMessages = {
  loading: 'Reading Arc portfolio…',
  SETUP_REQUIRED: 'Arc portfolio data is not enabled yet.',
  INDEXING: 'Zerion is indexing this address. Try again later.',
  RATE_LIMITED: 'Lookup limit reached. Try again later.',
  UNAVAILABLE: 'Arc portfolio data is temporarily unavailable.',
};

const groups = [
  ['Wallet balances', row => row.type === 'wallet'],
  ['DeFi debt', row => ['loan', 'borrowed'].includes(row.type)],
  ['Other Arc positions', row => row.type !== 'wallet' && !['loan', 'borrowed'].includes(row.type)],
];

function positionRows(observation) {
  if (!observation.positions.length) return '<p>No Arc positions returned by Zerion.</p>';
  return groups.map(([label, includes]) => {
    const rows = observation.positions.filter(includes);
    if (!rows.length) return '';
    return `<h4>${label}</h4><ul>${rows.map(row => {
      const usd = Number.isFinite(row.valueUsd) ? new Intl.NumberFormat('en', {
        style: 'currency', currency: 'USD', currencyDisplay: 'code',
      }).format(row.valueUsd) : '—';
      const fields = [row.symbol ?? row.name, row.protocol, row.type, row.quantity, usd].filter(Boolean);
      const evidence = [
        ['Market ID', row.marketId],
        ['Source block', row.sourceBlock],
        ['Source updated at', row.sourceUpdatedAt],
      ].filter(([, value]) => value != null);
      return `<li><span data-no-translate>${fields.map(value => escapeHtml(String(value))).join(' · ')}</span>
      ${evidence.length ? `<details><summary>Position source</summary><dl>${evidence.map(([label, value]) =>
        `<dt>${label}</dt><dd><code class="arc-position-evidence">${escapeHtml(String(value))}</code></dd>`).join('')}</dl></details>` : ''}</li>`;
    }).join('')}</ul>`;
  }).join('');
}

export function arcPortfolioHtml(state, address) {
  const observation = address && state.address === address.toLowerCase() ? state.observation : null;
  return `<section class="gateway-panel" aria-labelledby="arc-portfolio-title">
    <h3 id="arc-portfolio-title">My Arc portfolio</h3>
    <p>Refresh to share your public wallet address with Zerion for a read-only lookup.</p>
    <button type="button" class="arc-portfolio-refresh" ${!address || state.status === 'loading' ? 'disabled' : ''}>Refresh Arc portfolio</button>
    <p role="status">${!address ? 'Connect a wallet to view your Arc portfolio.' : statusMessages[state.status] ?? ''}</p>
    ${observation ? `<p><span>Source</span> <b>Zerion</b> · <span>Checked at</span> <time data-no-translate>${escapeHtml(observation.checkedAt)}</time></p>
    ${observation.partial ? '<p>Partial results from the first page.</p>' : ''}
    ${positionRows(observation)}` : ''}
    <details>
      <summary>USDC available after gas reserve</summary>
      <form class="arc-gas-reserve">
        <label>Manual gas reserve in USDC <input name="reserve" inputmode="decimal" maxlength="19" required></label>
        <button type="submit" ${address ? '' : 'disabled'}>Check Arc balance</button>
        <p>This read-only check uses your wallet RPC. Enter your own reserve. It is not a transaction fee quote.</p>
        <output></output>
      </form>
    </details>
  </section>`;
}

export function mountArcPortfolio(root, state, { address, render, fetcher = globalThis.fetch, provider = globalThis.ethereum }) {
  mountArcGasReserve(root, address, provider);
  root.querySelector('.arc-portfolio-refresh')?.addEventListener('click', async () => {
    if (!address || state.status === 'loading') return;
    const generation = ++state.generation;
    const normalized = address.toLowerCase();
    Object.assign(state, { address: normalized, status: 'loading', observation: null });
    render();
    try {
      const response = await fetcher(`/api/agent/arc-portfolio?address=${encodeURIComponent(normalized)}`, {
        cache: 'no-store', signal: AbortSignal.timeout(12000),
      });
      const result = await response.json();
      if (state.generation !== generation) return;
      if (response.status === 200 && result.status === 'OBSERVED' && result.address === normalized) {
        state.observation = result;
        state.status = 'OBSERVED';
      } else {
        state.status = Object.hasOwn(statusMessages, result.status) ? result.status : 'UNAVAILABLE';
      }
    } catch {
      if (state.generation !== generation) return;
      state.status = 'UNAVAILABLE';
    }
    render();
  });
}

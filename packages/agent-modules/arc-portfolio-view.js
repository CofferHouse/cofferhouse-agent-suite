import { escapeHtml } from '../shared/index.js';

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
  </section>`;
}

export function mountArcPortfolio(root, state, { address, render, fetcher = globalThis.fetch }) {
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

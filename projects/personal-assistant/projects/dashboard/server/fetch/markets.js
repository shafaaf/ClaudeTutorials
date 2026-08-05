// Live quotes for the big tech names + Bitcoin.
//
// These numbers are fetched, never generated. The LLM writes prose *around*
// this data and is told to use these figures verbatim — that's what keeps
// prices trustworthy. Keyless endpoints only, so this needs no extra credential.

const TICKERS = ['AAPL', 'MSFT', 'GOOGL', 'META', 'NVDA', 'AMZN'];

// Yahoo's public chart endpoint. The older /v7/finance/quote batch endpoint now
// requires a crumb/cookie, so we hit the per-symbol chart endpoint instead.
const YAHOO = (symbol) =>
  `https://query1.finance.yahoo.com/v8/finance/chart/${symbol}?interval=1d&range=5d`;

const COINGECKO =
  'https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=usd&include_24hr_change=true';

// Yahoo rejects requests without a browser-ish UA.
const HEADERS = { 'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)' };

async function fetchJson(url, label) {
  const res = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(12000) });
  if (!res.ok) throw new Error(`${label}: HTTP ${res.status}`);
  return res.json();
}

async function fetchQuote(symbol) {
  try {
    const data = await fetchJson(YAHOO(symbol), symbol);
    const result = data?.chart?.result?.[0];
    const meta = result?.meta;
    if (!meta?.regularMarketPrice) throw new Error('no price in response');

    const price = meta.regularMarketPrice;

    // meta.chartPreviousClose is the close *before the requested range* — over a
    // 5d range that's a week-old price, which would report a weekly move as if
    // it were a daily one. Derive the true prior close from the close series
    // instead, and only fall back to meta if the series is unusable.
    const closes = (result?.indicators?.quote?.[0]?.close || []).filter((c) => typeof c === 'number');
    const priorClose = closes.length >= 2
      ? closes[closes.length - 2]
      : (meta.previousClose ?? meta.chartPreviousClose ?? price);

    const changePct = priorClose ? ((price - priorClose) / priorClose) * 100 : 0;

    return {
      symbol,
      name: meta.shortName || symbol,
      price: Number(price.toFixed(2)),
      priorClose: Number(priorClose.toFixed(2)),
      changePct: Number(changePct.toFixed(2)),
      currency: meta.currency || 'USD',
      // Yahoo reports the last session's close outside market hours, so say
      // which session this is rather than implying it is live right now.
      asOf: meta.regularMarketTime ? new Date(meta.regularMarketTime * 1000).toISOString() : null,
    };
  } catch (err) {
    console.error(`[markets] ${symbol} failed: ${err.message}`);
    return null;
  }
}

async function fetchBitcoin() {
  try {
    const data = await fetchJson(COINGECKO, 'bitcoin');
    const btc = data?.bitcoin;
    if (!btc?.usd) throw new Error('no price in response');
    return {
      symbol: 'BTC',
      name: 'Bitcoin',
      price: Number(btc.usd.toFixed(2)),
      changePct: Number((btc.usd_24h_change ?? 0).toFixed(2)),
      currency: 'USD',
    };
  } catch (err) {
    console.error(`[markets] bitcoin failed: ${err.message}`);
    return null;
  }
}

async function fetchMarkets() {
  const [stocks, btc] = await Promise.all([
    Promise.all(TICKERS.map(fetchQuote)),
    fetchBitcoin(),
  ]);

  const quotes = [...stocks, btc].filter(Boolean);
  return { quotes, fetchedAt: new Date().toISOString() };
}

module.exports = { fetchMarkets, TICKERS };

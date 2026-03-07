const cache = global.__candlesCache || (global.__candlesCache = new Map());
const TTL_MS = 30 * 60 * 1000;

export default async function handler(req, res) {
  try {
    const key = process.env.FINNHUB_API_KEY;
    if (!key) return res.status(500).json({ ok: false, error: 'Missing FINNHUB_API_KEY' });

    const symbol = String(req.query.symbol || '').toUpperCase();
    const resolution = String(req.query.resolution || 'D');
    const days = Math.min(Math.max(parseInt(req.query.days || '260', 10), 60), 730);

    if (!symbol) return res.status(400).json({ ok: false, error: 'Missing symbol' });

    const cacheKey = `${symbol}:${resolution}:${days}`;
    const now = Date.now();
    const hit = cache.get(cacheKey);
    if (hit && now - hit.ts < TTL_MS) {
      return res.status(200).json({ ok: true, data: hit.value, ts: hit.ts, cached: true });
    }

    const to = Math.floor(now / 1000);
    const from = to - days * 24 * 60 * 60;
    const url = `https://finnhub.io/api/v1/stock/candle?symbol=${encodeURIComponent(symbol)}&resolution=${encodeURIComponent(resolution)}&from=${from}&to=${to}&token=${key}`;
    const r = await fetch(url);
    if (!r.ok) throw new Error(`Finnhub candles failed for ${symbol}: ${r.status}`);
    const j = await r.json();
    if (j?.s !== 'ok' || !Array.isArray(j.t)) throw new Error(`No candle data returned for ${symbol}`);

    const value = j.t.map((t, i) => ({
      t,
      date: new Date(t * 1000).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
      iso: new Date(t * 1000).toISOString(),
      o: j.o[i],
      h: j.h[i],
      l: j.l[i],
      c: j.c[i],
      vol: j.v[i],
    }));

    cache.set(cacheKey, { ts: now, value });
    return res.status(200).json({ ok: true, data: value, ts: now });
  } catch (error) {
    return res.status(500).json({ ok: false, error: String(error?.message || error) });
  }
}

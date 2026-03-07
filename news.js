const cache = global.__newsCache || (global.__newsCache = new Map());
const TTL_MS = 2 * 60 * 1000;

function fmtDate(d) {
  return d.toISOString().slice(0, 10);
}

export default async function handler(req, res) {
  try {
    const key = process.env.FINNHUB_API_KEY;
    if (!key) return res.status(500).json({ ok: false, error: 'Missing FINNHUB_API_KEY' });

    const tickers = String(req.query.tickers || '')
      .split(',')
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean);

    if (!tickers.length) return res.status(400).json({ ok: false, error: 'No tickers provided' });

    const now = Date.now();
    const from = new Date(now - 7 * 24 * 60 * 60 * 1000);
    const to = new Date(now);
    const out = {};
    const need = [];

    for (const t of tickers) {
      const hit = cache.get(t);
      if (hit && now - hit.ts < TTL_MS) out[t] = hit.value;
      else need.push(t);
    }

    await Promise.all(
      need.map(async (t) => {
        const url = `https://finnhub.io/api/v1/company-news?symbol=${encodeURIComponent(t)}&from=${fmtDate(from)}&to=${fmtDate(to)}&token=${key}`;
        const r = await fetch(url);
        if (!r.ok) throw new Error(`Finnhub news failed for ${t}: ${r.status}`);
        const items = await r.json();
        const value = (Array.isArray(items) ? items : [])
          .sort((a, b) => (b.datetime || 0) - (a.datetime || 0))
          .slice(0, 10)
          .map((n) => ({
            headline: n.headline || '',
            source: n.source || '',
            url: n.url || '',
            datetime: n.datetime || 0,
            summary: n.summary || '',
            image: n.image || '',
          }));
        cache.set(t, { ts: now, value });
        out[t] = value;
      })
    );

    return res.status(200).json({ ok: true, data: out, ts: now });
  } catch (error) {
    return res.status(500).json({ ok: false, error: String(error?.message || error) });
  }
}

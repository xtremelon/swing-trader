const cache = global.__quotesCache || (global.__quotesCache = new Map());
const TTL_MS = 15 * 1000;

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
    const out = {};
    const need = [];

    for (const t of tickers) {
      const hit = cache.get(t);
      if (hit && now - hit.ts < TTL_MS) out[t] = hit.value;
      else need.push(t);
    }

    await Promise.all(
      need.map(async (t) => {
        const r = await fetch(`https://finnhub.io/api/v1/quote?symbol=${encodeURIComponent(t)}&token=${key}`);
        if (!r.ok) throw new Error(`Finnhub quote failed for ${t}: ${r.status}`);
        const q = await r.json();
        if (typeof q.c === 'number' && q.c > 0) {
          const value = {
            p: q.c,
            ch: typeof q.dp === 'number' ? q.dp : (q.pc ? ((q.c - q.pc) / q.pc) * 100 : 0),
            d: typeof q.d === 'number' ? q.d : null,
            pc: typeof q.pc === 'number' ? q.pc : null,
            h: typeof q.h === 'number' ? q.h : null,
            l: typeof q.l === 'number' ? q.l : null,
            o: typeof q.o === 'number' ? q.o : null,
          };
          cache.set(t, { ts: now, value });
          out[t] = value;
        }
      })
    );

    return res.status(200).json({ ok: true, data: out, ts: now });
  } catch (error) {
    return res.status(500).json({ ok: false, error: String(error?.message || error) });
  }
}

export default async function handler(req, res) {
  try {
    if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'POST only' });

    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      return res.status(200).json({ ok: true, text: 'AI summary is disabled because OPENAI_API_KEY is not set. Live prices, candles, indicators, and news still work.' });
    }

    const { ticker, company, price, changePct, indicators, plan, news } = req.body || {};
    if (!ticker) return res.status(400).json({ ok: false, error: 'Missing ticker' });

    const headlines = Array.isArray(news) && news.length
      ? news.map((n) => `- ${n.headline} (${n.source})`).join('\n')
      : '- No recent headlines provided';

    const prompt = `You are a disciplined swing trader focused on 2-5 day trades.\n\nTicker: ${ticker} (${company || ''})\nPrice: $${Number(price || 0).toFixed(2)}\nToday: ${Number(changePct || 0).toFixed(2)}%\n\nLatest indicators:\n${JSON.stringify(indicators || {}, null, 2)}\n\nDraft trade plan:\n${JSON.stringify(plan || {}, null, 2)}\n\nRecent news:\n${headlines}\n\nReturn exactly 5 concise bullet points:\n- Verdict: BUY / WATCH / AVOID\n- Strongest technical reason (include exact value)\n- Biggest news catalyst or risk\n- Exact entry / stop / target numbers\n- Specific early-exit trigger\nNo disclaimer.`;

    const r = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        temperature: 0.2,
        max_tokens: 350,
        messages: [{ role: 'user', content: prompt }],
      }),
    });

    const json = await r.json();
    if (!r.ok) {
      return res.status(500).json({ ok: false, error: json?.error?.message || 'OpenAI request failed' });
    }

    const text = json?.choices?.[0]?.message?.content || 'No AI response.';
    return res.status(200).json({ ok: true, text });
  } catch (error) {
    return res.status(500).json({ ok: false, error: String(error?.message || error) });
  }
}

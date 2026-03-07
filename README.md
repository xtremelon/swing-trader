# Swing Trader Pro

A Next.js dashboard with:
- real historical daily candles from Finnhub
- live quotes refreshed every 15 seconds
- company news refreshed every 2 minutes
- real technical indicators (EMA, RSI, MACD, ATR, Stochastic, Williams %R, Bollinger, Donchian, SuperTrend, Fibonacci)
- optional AI summary using OpenAI

## 1. Install

```bash
npm install
```

## 2. Configure keys

Copy `.env.example` to `.env.local` and fill in at least:

```bash
FINNHUB_API_KEY=your_key_here
```

Optional:

```bash
OPENAI_API_KEY=your_key_here
```

## 3. Run locally

```bash
npm run dev
```

Open http://localhost:3000

## 4. Deploy on Vercel

- push the folder to GitHub
- import the repo into Vercel
- add the same environment variables in Vercel project settings
- deploy

## Notes

- Do **not** commit `.env.local`
- Finnhub free plan has rate limits
- AI summary is optional; the dashboard still works without `OPENAI_API_KEY`

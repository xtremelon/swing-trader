import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

const STOCKS = [
  { t:'NVDA', n:'NVIDIA', sec:'AI Chips',  cap:'4.4T', pe:35,  short:1.8 },
  { t:'MSFT', n:'Microsoft', sec:'Cloud', cap:'3.0T', pe:32, short:0.6 },
  { t:'META', n:'Meta', sec:'Social/AI', cap:'1.55T', pe:28, short:0.7 },
  { t:'AMZN', n:'Amazon', sec:'Cloud', cap:'2.21T', pe:38, short:0.8 },
  { t:'GOOGL', n:'Alphabet', sec:'AI/Ads', cap:'2.15T', pe:21, short:0.9 },
  { t:'AAPL', n:'Apple', sec:'Consumer', cap:'3.97T', pe:34, short:0.7 },
  { t:'TSLA', n:'Tesla', sec:'EV/Robot', cap:'1.24T', pe:374, short:2.2 },
  { t:'PLTR', n:'Palantir', sec:'AI Gov', cap:'336B', pe:186, short:3.2 },
  { t:'AVGO', n:'Broadcom', sec:'Semis', cap:'1.1T', pe:38, short:1.2 },
  { t:'LLY', n:'Eli Lilly', sec:'Pharma', cap:'800B', pe:52, short:0.9 },
  { t:'MU', n:'Micron', sec:'Memory', cap:'114B', pe:22, short:2.1 },
  { t:'NFLX', n:'Netflix', sec:'Streaming', cap:'420B', pe:44, short:1.9 },
];

const BG = '#030a13';
const CARD = '#060f1c';
const BDR = '#0f2035';
const DIM = '#3d5a7a';
const DIMR = '#1a3050';
const TXT = '#dde8f5';
const BLU = '#38bdf8';

function getLivePrice(live, fallback = 0) {
  if (!live) return fallback;
  if (typeof live.price === 'number') return live.price;
  if (typeof live.p === 'number') return live.p;
  return fallback;
}

function getLiveChangePct(live, fallback = 0) {
  if (!live) return fallback;
  if (typeof live.percent === 'number') return live.percent;
  if (typeof live.ch === 'number') return live.ch;
  return fallback;
}

function calcEMA(vals, n) {
  if (!vals?.length) return [];
  const k = 2 / (n + 1);
  let e = vals[0];
  return vals.map((v, i) => {
    e = i === 0 ? v : v * k + e * (1 - k);
    return +e.toFixed(4);
  });
}

function calcRSI(closes, n = 14) {
  if (!closes || closes.length < n + 1) return new Array(closes?.length || 0).fill(null);
  const out = new Array(closes.length).fill(null);
  let gains = 0, losses = 0;
  for (let i = 1; i <= n; i++) {
    const d = closes[i] - closes[i - 1];
    if (d >= 0) gains += d; else losses -= d;
  }
  let avgG = gains / n;
  let avgL = losses / n;
  out[n] = avgL === 0 ? 100 : +(100 - 100 / (1 + avgG / avgL)).toFixed(1);
  for (let i = n + 1; i < closes.length; i++) {
    const d = closes[i] - closes[i - 1];
    const g = d > 0 ? d : 0;
    const l = d < 0 ? -d : 0;
    avgG = (avgG * (n - 1) + g) / n;
    avgL = (avgL * (n - 1) + l) / n;
    out[i] = avgL === 0 ? 100 : +(100 - 100 / (1 + avgG / avgL)).toFixed(1);
  }
  return out;
}

function calcMACD(closes) {
  const e12 = calcEMA(closes, 12);
  const e26 = calcEMA(closes, 26);
  const line = closes.map((_, i) => +(e12[i] - e26[i]).toFixed(4));
  const sig = calcEMA(line, 9);
  const hist = line.map((v, i) => +(v - sig[i]).toFixed(4));
  return { line, sig, hist };
}

function calcBollinger(closes, n = 20) {
  return closes.map((_, i) => {
    if (i < n - 1) return { mid: null, upper: null, lower: null };
    const sl = closes.slice(i - n + 1, i + 1);
    const mean = sl.reduce((a, b) => a + b, 0) / n;
    const std = Math.sqrt(sl.reduce((a, b) => a + (b - mean) ** 2, 0) / n);
    return {
      mid: +mean.toFixed(2),
      upper: +(mean + 2 * std).toFixed(2),
      lower: +(mean - 2 * std).toFixed(2),
    };
  });
}

function calcATR(bars, n = 14) {
  if (!bars?.length) return [];
  const trs = bars.map((b, i) => {
    if (i === 0) return b.h - b.l;
    const pc = bars[i - 1].c;
    return Math.max(b.h - b.l, Math.abs(b.h - pc), Math.abs(b.l - pc));
  });
  if (trs.length < n) return new Array(trs.length).fill(null);
  const out = new Array(trs.length).fill(null);
  let atr = trs.slice(0, n).reduce((a, b) => a + b, 0) / n;
  out[n - 1] = +atr.toFixed(3);
  for (let i = n; i < trs.length; i++) {
    atr = (atr * (n - 1) + trs[i]) / n;
    out[i] = +atr.toFixed(3);
  }
  return out;
}

function calcStoch(bars, n = 14) {
  const ks = bars.map((b, i) => {
    if (i < n - 1) return null;
    const sl = bars.slice(i - n + 1, i + 1);
    const hi = Math.max(...sl.map((x) => x.h));
    const lo = Math.min(...sl.map((x) => x.l));
    return hi === lo ? 50 : +(((b.c - lo) / (hi - lo)) * 100).toFixed(1);
  });
  const ds = ks.map((k, i) => {
    if (k == null) return null;
    const sl = ks.slice(Math.max(0, i - 2), i + 1).filter((x) => x != null);
    return sl.length ? +(sl.reduce((a, b) => a + b, 0) / sl.length).toFixed(1) : null;
  });
  return ks.map((k, i) => ({ k, d: ds[i] }));
}

function calcWilliamsR(bars, n = 14) {
  return bars.map((b, i) => {
    if (i < n - 1) return null;
    const sl = bars.slice(i - n + 1, i + 1);
    const hi = Math.max(...sl.map((x) => x.h));
    const lo = Math.min(...sl.map((x) => x.l));
    return hi === lo ? -50 : +(((hi - b.c) / (hi - lo)) * -100).toFixed(1);
  });
}

function calcDonchian(bars, n = 20) {
  return bars.map((_, i) => {
    if (i < n - 1) return { upper: null, lower: null };
    const sl = bars.slice(i - n + 1, i + 1);
    return {
      upper: +Math.max(...sl.map((b) => b.h)).toFixed(2),
      lower: +Math.min(...sl.map((b) => b.l)).toFixed(2),
    };
  });
}

function calcSupertrend(bars, mult = 3, n = 14) {
  const atr = calcATR(bars, n);
  const out = new Array(bars.length).fill(null);
  let finalUpper = null;
  let finalLower = null;
  let trend = 1;
  for (let i = 0; i < bars.length; i++) {
    if (atr[i] == null) {
      out[i] = { trend: 1, level: bars[i].c };
      continue;
    }
    const b = bars[i];
    const mid = (b.h + b.l) / 2;
    const basicUpper = +(mid + mult * atr[i]).toFixed(2);
    const basicLower = +(mid - mult * atr[i]).toFixed(2);
    if (i === 0 || finalUpper == null || finalLower == null) {
      finalUpper = basicUpper;
      finalLower = basicLower;
      out[i] = { trend, level: finalLower };
      continue;
    }
    const prevClose = bars[i - 1].c;
    finalUpper = basicUpper < finalUpper || prevClose > finalUpper ? basicUpper : finalUpper;
    finalLower = basicLower > finalLower || prevClose < finalLower ? basicLower : finalLower;
    if (trend === 1 && b.c < finalLower) trend = -1;
    else if (trend === -1 && b.c > finalUpper) trend = 1;
    out[i] = { trend, level: +(trend === 1 ? finalLower : finalUpper).toFixed(2) };
  }
  return out;
}

function calcFib(bars) {
  const recent = bars.slice(-20);
  const hi = Math.max(...recent.map((b) => b.h));
  const lo = Math.min(...recent.map((b) => b.l));
  const rng = hi - lo;
  return {
    hi, lo,
    f236: +(hi - rng * 0.236).toFixed(2),
    f382: +(hi - rng * 0.382).toFixed(2),
    f500: +(hi - rng * 0.5).toFixed(2),
    f618: +(hi - rng * 0.618).toFixed(2),
    f786: +(hi - rng * 0.786).toFixed(2),
  };
}

function buildIndicators(bars) {
  const closes = bars.map((b) => b.c);
  const e8 = calcEMA(closes, 8);
  const e21 = calcEMA(closes, 21);
  const e50 = calcEMA(closes, 50);
  const rsi = calcRSI(closes, 14);
  const macd = calcMACD(closes);
  const bb = calcBollinger(closes, 20);
  const atr = calcATR(bars, 14);
  const stoch = calcStoch(bars, 14);
  const will = calcWilliamsR(bars, 14);
  const dc = calcDonchian(bars, 20);
  const st = calcSupertrend(bars, 3, 14);
  return bars.map((b, i) => ({
    ...b,
    e8: e8[i],
    e21: e21[i],
    e50: e50[i],
    rsi: rsi[i],
    macdLine: macd.line[i],
    macdSig: macd.sig[i],
    macdHist: macd.hist[i],
    bMid: bb[i].mid,
    bUpper: bb[i].upper,
    bLower: bb[i].lower,
    atr: atr[i],
    stochK: stoch[i].k,
    stochD: stoch[i].d,
    willR: will[i],
    dcUp: dc[i].upper,
    dcLo: dc[i].lower,
    stTrend: st[i]?.trend ?? 1,
    stLevel: st[i]?.level ?? b.c,
  }));
}

function calcScore(inds) {
  const last = inds?.at(-1);
  const prev = inds?.at(-2);
  if (!last || !prev) return { score: 50, reasons: [] };
  let s = 50;
  const reasons = [];
  if (last.e8 > last.e21 && last.e21 > last.e50) { s += 18; reasons.push('EMA bullish stack 8>21>50'); }
  else if (last.e8 < last.e21 && last.e21 < last.e50) { s -= 18; reasons.push('EMA bearish stack'); }
  else if (last.e8 > last.e21) { s += 8; reasons.push('EMA 8 above 21'); }
  else { s -= 8; reasons.push('EMA 8 below 21'); }

  if (last.macdHist > 0 && prev.macdHist <= 0) { s += 15; reasons.push('MACD fresh bullish cross'); }
  else if (last.macdHist < 0 && prev.macdHist >= 0) { s -= 15; reasons.push('MACD fresh bearish cross'); }
  else if (last.macdHist > 0) { s += 7; reasons.push('MACD histogram positive'); }
  else { s -= 7; reasons.push('MACD histogram negative'); }

  const rsi = last.rsi;
  if (rsi != null) {
    if (rsi >= 50 && rsi <= 65) { s += 12; reasons.push(`RSI ${rsi} sweet spot`); }
    else if (rsi > 30 && rsi < 50) { s += 4; reasons.push(`RSI ${rsi} recovering`); }
    else if (rsi <= 30) { s += 9; reasons.push(`RSI ${rsi} oversold`); }
    else if (rsi > 75) { s -= 14; reasons.push(`RSI ${rsi} overbought`); }
    else if (rsi > 65) { s -= 5; reasons.push(`RSI ${rsi} elevated`); }
  }

  const sk = last.stochK, sd = last.stochD;
  if (sk != null && sd != null) {
    if (sk < 20 && sk > sd) { s += 10; reasons.push('Stoch oversold crossover'); }
    else if (sk > 80 && sk < sd) { s -= 10; reasons.push('Stoch overbought crossover'); }
    else if (sk > sd) s += 4;
    else s -= 4;
  }

  if (last.bLower != null && last.c < last.bLower) { s += 10; reasons.push('Price below lower Bollinger'); }
  else if (last.bUpper != null && last.c > last.bUpper) { s -= 10; reasons.push('Price above upper Bollinger'); }
  else if (last.bMid != null && last.c > last.bMid) s += 4;
  else s -= 2;

  if (last.willR != null) {
    if (last.willR < -80) { s += 8; reasons.push(`Williams %R ${last.willR} oversold`); }
    else if (last.willR > -20) { s -= 8; reasons.push(`Williams %R ${last.willR} overbought`); }
  }

  if (last.stTrend === 1) { s += 8; reasons.push('SuperTrend bullish'); }
  else { s -= 8; reasons.push('SuperTrend bearish'); }

  if (last.dcUp != null && last.c >= last.dcUp * 0.998) { s += 7; reasons.push('Donchian upper breakout'); }
  else if (last.dcLo != null && last.c <= last.dcLo * 1.002) { s -= 7; reasons.push('Donchian lower breakdown'); }

  if (inds.length >= 4) {
    const base = inds[inds.length - 4]?.c;
    if (base) {
      const mom = ((last.c - base) / base) * 100;
      if (mom > 2) { s += 6; reasons.push(`3-day momentum +${mom.toFixed(1)}%`); }
      else if (mom < -2) { s -= 6; reasons.push(`3-day momentum ${mom.toFixed(1)}%`); }
    }
  }

  return { score: Math.max(0, Math.min(100, Math.round(s))), reasons };
}

function getSig(sc) {
  if (sc >= 75) return { l: 'STRONG BUY', c: '#00ffa3' };
  if (sc >= 60) return { l: 'BUY', c: '#4ade80' };
  if (sc >= 45) return { l: 'WATCH', c: '#fbbf24' };
  if (sc >= 30) return { l: 'AVOID', c: '#f97316' };
  return { l: 'BEARISH', c: '#ef4444' };
}

function getPlan(stock, inds, liveP) {
  const last = inds?.at(-1);
  const atr = last?.atr || Math.max((liveP || 1) * 0.03, 1);
  const { score } = calcScore(inds);
  const entry = +(liveP * (score >= 65 ? 0.999 : 1)).toFixed(2);
  const sl = +(entry - atr * 1.5).toFixed(2);
  const t1 = +(entry + atr * 2.0).toFixed(2);
  const t2 = +(entry + atr * 3.5).toFixed(2);
  return {
    entry,
    sl,
    slPct: +(((entry - sl) / entry) * 100).toFixed(1),
    t1,
    t2,
    t1Pct: +(((t1 - entry) / entry) * 100).toFixed(1),
    t2Pct: +(((t2 - entry) / entry) * 100).toFixed(1),
    rr: +(((t1 - entry) / Math.max(entry - sl, 0.01))).toFixed(2),
    hold: score >= 75 ? '2–3 days' : score >= 58 ? '3–5 days' : score >= 42 ? '1–2 days' : 'AVOID',
  };
}

function pickColor(up) {
  return up ? '#4ade80' : '#ef4444';
}

function Stat({ label, value, color = TXT }) {
  return (
    <div style={{ textAlign: 'center' }}>
      <div style={{ fontSize: 7, color: DIM }}>{label}</div>
      <div style={{ fontSize: 10, fontWeight: 700, color }}>{value}</div>
    </div>
  );
}

function TooltipCard({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  const d = payload[0]?.payload;
  return (
    <div style={{ background:'#04090f', border:`1px solid ${BDR}`, borderRadius:6, padding:'6px 10px', fontSize:10, fontFamily:'monospace' }}>
      <div style={{ color: BLU, fontWeight: 700, marginBottom: 3 }}>{d?.date || label}</div>
      {d?.o != null && <div style={{ color: TXT }}>O/H/L/C: <b>{d.o.toFixed(2)}</b> / <b>{d.h.toFixed(2)}</b> / <b>{d.l.toFixed(2)}</b> / <b>{d.c.toFixed(2)}</b></div>}
      {d?.vol != null && <div style={{ color: DIM }}>Vol: <b>{(d.vol / 1e6).toFixed(1)}M</b></div>}
      {d?.rsi != null && <div style={{ color: DIM }}>RSI: <b>{d.rsi}</b></div>}
    </div>
  );
}

function MiniCard({ stock, live, series, selected, onClick }) {
  const inds = series?.inds || [];
  const price = getLivePrice(live, inds.at(-1)?.c ?? 0);
  const change = getLiveChangePct(live, 0);
  const score = calcScore(inds).score;
  const sig = getSig(score);
  const plan = getPlan(stock, inds, price);
  const up = change >= 0;
  const spark = inds.slice(-12).map((b) => ({ v: b.c })).concat([{ v: price }]);

  return (
    <div onClick={onClick} style={{
      background: selected ? '#0a1e33' : CARD,
      border: `1px solid ${selected ? BLU : BDR}`,
      borderLeft: `3px solid ${sig.c}`,
      borderRadius: 8,
      padding: '9px 10px',
      cursor: 'pointer',
    }}>
      <div style={{ display:'flex', justifyContent:'space-between', marginBottom:4 }}>
        <div>
          <div style={{ display:'flex', alignItems:'center', gap:5 }}>
            <span style={{ fontSize:12, fontWeight:700, color:TXT }}>{stock.t}</span>
            <span style={{ fontSize:7, background:sig.c+'25', color:sig.c, padding:'1px 5px', borderRadius:3, fontWeight:800 }}>{sig.l}</span>
          </div>
          <div style={{ fontSize:8, color:DIM }}>{stock.sec}</div>
        </div>
        <div style={{ textAlign:'right' }}>
          <div style={{ fontSize:13, fontWeight:700, color:pickColor(up) }}>${price.toFixed(2)}</div>
          <div style={{ fontSize:9, color:pickColor(up) }}>{up ? '▲' : '▼'}{Math.abs(change).toFixed(2)}%</div>
        </div>
      </div>
      <div style={{ height:26, marginBottom:5 }}>
        <ResponsiveContainer width="100%" height={26}>
          <AreaChart data={spark} margin={{ top:1, right:0, left:0, bottom:0 }}>
            <defs>
              <linearGradient id={`g-${stock.t}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={pickColor(up)} stopOpacity={0.35} />
                <stop offset="95%" stopColor={pickColor(up)} stopOpacity={0} />
              </linearGradient>
            </defs>
            <Area type="monotone" dataKey="v" stroke={pickColor(up)} fill={`url(#g-${stock.t})`} dot={false} strokeWidth={1.4} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr 1fr', gap:3 }}>
        <div style={{ background:BG, borderRadius:4, padding:'3px 5px' }}><div style={{ fontSize:7, color:DIM }}>SCORE</div><div style={{ fontSize:9, fontWeight:700, color:sig.c }}>{score}/100</div></div>
        <div style={{ background:BG, borderRadius:4, padding:'3px 5px' }}><div style={{ fontSize:7, color:DIM }}>STOP</div><div style={{ fontSize:9, fontWeight:700, color:'#ef4444' }}>${plan.sl}</div></div>
        <div style={{ background:BG, borderRadius:4, padding:'3px 5px' }}><div style={{ fontSize:7, color:DIM }}>T1</div><div style={{ fontSize:9, fontWeight:700, color:'#4ade80' }}>${plan.t1}</div></div>
      </div>
    </div>
  );
}

function NewsList({ items }) {
  if (!items?.length) return <div style={{ fontSize:11, color:DIMR }}>No recent headlines returned.</div>;
  return (
    <div style={{ display:'flex', flexDirection:'column', gap:8 }}>
      {items.map((n, i) => (
        <a key={i} href={n.url} target="_blank" rel="noreferrer" style={{ textDecoration:'none', color:TXT, background:BG, border:`1px solid ${BDR}`, borderRadius:8, padding:'10px 10px' }}>
          <div style={{ fontSize:11, fontWeight:700, marginBottom:4 }}>{n.headline}</div>
          <div style={{ fontSize:9, color:DIM }}>{n.source} · {n.datetime ? new Date(n.datetime * 1000).toLocaleString() : ''}</div>
          {n.summary ? <div style={{ marginTop:6, fontSize:10, color:'#b0c4de', lineHeight:1.5 }}>{n.summary.slice(0, 220)}{n.summary.length > 220 ? '...' : ''}</div> : null}
        </a>
      ))}
    </div>
  );
}

function Detail({ stock, live, series, news, aiCache, setAiCache }) {
  const [tab, setTab] = useState('setup');
  const [loadingAI, setLoadingAI] = useState(false);

  const inds = series?.inds || [];
  const bars = series?.bars || [];
  const price = getLivePrice(live, inds.at(-1)?.c ?? 0);
  const change = getLiveChangePct(live, 0);
  const last = inds.at(-1);
  const score = calcScore(inds);
  const sig = getSig(score.score);
  const plan = getPlan(stock, inds, price);
  const fib = bars.length ? calcFib(bars) : null;
  const disp = inds.slice(-60);
  const up = change >= 0;
  const volBase = bars.slice(-20).reduce((a, b) => a + (b.vol || 0), 0) / Math.max(1, Math.min(20, bars.length));
  const volRatio = bars.length ? +((bars.at(-1).vol || 0) / Math.max(volBase, 1)).toFixed(2) : 0;

  const runAI = async () => {
    setLoadingAI(true);
    try {
      const r = await fetch('/api/ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ticker: stock.t,
          company: stock.n,
          price,
          changePct: change,
          indicators: {
            score: score.score,
            ema8: last?.e8,
            ema21: last?.e21,
            ema50: last?.e50,
            rsi14: last?.rsi,
            macdHist: last?.macdHist,
            atr14: last?.atr,
            stochK: last?.stochK,
            stochD: last?.stochD,
            willR: last?.willR,
            donchianUpper: last?.dcUp,
            donchianLower: last?.dcLo,
            supertrend: last?.stTrend,
            supertrendLevel: last?.stLevel,
            volumeRatio: volRatio,
          },
          plan,
          news: news || [],
        }),
      });
      const j = await r.json();
      if (!r.ok || !j.ok) throw new Error(j.error || 'AI failed');
      setAiCache((p) => ({ ...p, [stock.t]: j.text }));
    } catch (e) {
      setAiCache((p) => ({ ...p, [stock.t]: `AI error: ${String(e?.message || e)}` }));
    }
    setLoadingAI(false);
  };

  const tabs = [['setup','🎯 Setup'], ['chart','📈 Price'], ['osc','〰 Oscillators'], ['news','📰 News'], ['ai','🤖 AI']];

  return (
    <div style={{ display:'flex', flexDirection:'column', gap:8 }}>
      <div style={{ background:CARD, border:`1px solid ${BDR}`, borderRadius:10, padding:'12px 14px' }}>
        <div style={{ display:'flex', justifyContent:'space-between', flexWrap:'wrap', gap:8, marginBottom:10 }}>
          <div>
            <div style={{ fontSize:18, fontWeight:800, color:TXT }}>{stock.t} <span style={{ fontSize:11, color:DIM, fontWeight:400 }}>— {stock.n}</span></div>
            <div style={{ fontSize:9, color:DIM, marginTop:2 }}>{stock.sec} · Cap {stock.cap} · PE {stock.pe}x · Short {stock.short}%</div>
          </div>
          <div style={{ textAlign:'right' }}>
            <div style={{ fontSize:22, fontWeight:800, color:pickColor(up), fontVariantNumeric:'tabular-nums' }}>${price.toFixed(2)}</div>
            <div style={{ fontSize:10, color:pickColor(up) }}>{up ? '▲' : '▼'}{Math.abs(change).toFixed(2)}% today</div>
          </div>
        </div>
        <div style={{ background:sig.c+'10', border:`1px solid ${sig.c}33`, borderRadius:8, padding:'8px 12px', display:'flex', justifyContent:'space-between', alignItems:'center', flexWrap:'wrap', gap:8 }}>
          <div>
            <div style={{ fontSize:7, color:DIM, textTransform:'uppercase', letterSpacing:1.5, marginBottom:1 }}>Swing Signal</div>
            <div style={{ fontSize:16, fontWeight:800, color:sig.c }}>{sig.l}</div>
            <div style={{ fontSize:9, color:DIM }}>Hold: <span style={{ color:sig.c }}>{plan.hold}</span></div>
          </div>
          <div style={{ display:'flex', gap:10, flexWrap:'wrap' }}>
            <Stat label="Score" value={`${score.score}/100`} color={sig.c} />
            <Stat label="RSI" value={last?.rsi?.toFixed(0) ?? '—'} color={last?.rsi > 70 ? '#ef4444' : last?.rsi < 30 ? '#4ade80' : '#94a3b8'} />
            <Stat label="MACD" value={last?.macdHist > 0 ? '↑ Bull' : '↓ Bear'} color={last?.macdHist > 0 ? '#4ade80' : '#ef4444'} />
            <Stat label="ATR" value={last?.atr?.toFixed(2) ?? '—'} color="#94a3b8" />
            <Stat label="Vol" value={`${volRatio}x`} color={volRatio > 1.5 ? '#ef4444' : '#64748b'} />
          </div>
        </div>
      </div>

      <div style={{ display:'flex', gap:4, flexWrap:'wrap' }}>
        {tabs.map(([id, label]) => (
          <button key={id} onClick={() => setTab(id)} style={{
            background: tab === id ? '#0f2540' : 'none',
            border: `1px solid ${tab === id ? BLU : BDR}`,
            color: tab === id ? BLU : DIM,
            padding:'4px 11px', borderRadius:5, cursor:'pointer', fontFamily:'monospace', fontSize:9, fontWeight: tab === id ? 700 : 400,
          }}>{label}</button>
        ))}
      </div>

      {tab === 'setup' && (
        <div style={{ display:'flex', flexDirection:'column', gap:8 }}>
          <div style={{ background:CARD, border:`1px solid ${sig.c}33`, borderRadius:10, padding:'13px 14px' }}>
            <div style={{ fontSize:9, color:DIM, textTransform:'uppercase', letterSpacing:1.5, marginBottom:10 }}>Trade Plan</div>
            <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit,minmax(120px,1fr))', gap:7, marginBottom:12 }}>
              {[
                { l:'Entry', v:`$${plan.entry}`, c:BLU, sub:'Trigger buy' },
                { l:'🛑 Stop', v:`$${plan.sl}`, c:'#ef4444', sub:`-${plan.slPct}%` },
                { l:'🎯 Target 1', v:`$${plan.t1}`, c:'#4ade80', sub:`+${plan.t1Pct}%` },
                { l:'🎯 Target 2', v:`$${plan.t2}`, c:'#00ffa3', sub:`+${plan.t2Pct}%` },
                { l:'Risk/Reward', v:`${plan.rr}:1`, c:plan.rr >= 2 ? '#4ade80' : '#f97316', sub:plan.rr >= 2 ? 'Good' : 'Low' },
                { l:'Hold', v:plan.hold, c:sig.c, sub:'Then reassess' },
              ].map((m, i) => (
                <div key={i} style={{ background:BG, border:`1px solid ${BDR}`, borderRadius:8, padding:'8px 10px' }}>
                  <div style={{ fontSize:7, color:DIM, marginBottom:3 }}>{m.l}</div>
                  <div style={{ fontSize:14, fontWeight:800, color:m.c }}>{m.v}</div>
                  <div style={{ fontSize:8, color:DIM, marginTop:2 }}>{m.sub}</div>
                </div>
              ))}
            </div>
            <div style={{ background:BG, borderRadius:7, padding:'10px 12px', border:`1px solid ${BDR}`, fontSize:11, color:'#b0c4de', lineHeight:1.8 }}>
              <div style={{ color:sig.c, fontWeight:700, marginBottom:5, fontSize:10 }}>📋 PLAIN ENGLISH PLAN</div>
              {score.score >= 58 ? (
                <>
                  <div>① Buy <b>{stock.t}</b> near <b>${plan.entry}</b></div>
                  <div>② Stop loss at <b>${plan.sl}</b> — exit if it hits</div>
                  <div>③ Sell part at <b>${plan.t1}</b></div>
                  <div>④ Let the rest run toward <b>${plan.t2}</b> if trend stays intact</div>
                  <div>⑤ Re-check news every morning before market open</div>
                </>
              ) : (
                <div style={{ color:'#f97316' }}>⚠ Setup is not ideal right now. Wait for better momentum or a pullback into support.</div>
              )}
            </div>
          </div>

          <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:8 }}>
            <div style={{ background:CARD, border:`1px solid ${BDR}`, borderRadius:10, padding:'11px 12px' }}>
              <div style={{ fontSize:9, color:DIM, textTransform:'uppercase', letterSpacing:1.5, marginBottom:8 }}>Why This Score</div>
              {score.reasons.slice(0, 8).map((r, i) => <div key={i} style={{ fontSize:10, color:'#b0c4de', padding:'2px 0', borderBottom:`1px solid ${BDR}22` }}>{r}</div>)}
            </div>
            <div style={{ background:CARD, border:`1px solid ${BDR}`, borderRadius:10, padding:'11px 12px' }}>
              <div style={{ fontSize:9, color:DIM, textTransform:'uppercase', letterSpacing:1.5, marginBottom:8 }}>Key Levels</div>
              {fib && [
                ['Swing High', fib.hi, '#ef4444'],
                ['38.2%', fib.f382, '#fbbf24'],
                ['50.0%', fib.f500, '#4ade80'],
                ['61.8%', fib.f618, '#00ffa3'],
                ['Swing Low', fib.lo, '#a78bfa'],
              ].map(([label, val, color]) => (
                <div key={label} style={{ display:'flex', justifyContent:'space-between', padding:'5px 0', borderBottom:`1px solid ${BDR}22` }}>
                  <span style={{ fontSize:10, color }}>{label}</span>
                  <span style={{ fontSize:10, color:TXT, fontWeight:700 }}>${val}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'chart' && (
        <div style={{ display:'flex', flexDirection:'column', gap:8 }}>
          <div style={{ background:CARD, border:`1px solid ${BDR}`, borderRadius:10, padding:'12px 12px' }}>
            <div style={{ fontSize:9, color:DIM, marginBottom:7 }}>Real daily candles with EMA8/21/50, Bollinger Bands, stop, and targets</div>
            <ResponsiveContainer width="100%" height={240}>
              <ComposedChart data={disp} margin={{ top:5, right:8, left:0, bottom:0 }}>
                <defs>
                  <linearGradient id="pg" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={score.score >= 58 ? '#4ade80' : '#ef4444'} stopOpacity={0.12} />
                    <stop offset="95%" stopColor={score.score >= 58 ? '#4ade80' : '#ef4444'} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="2 3" stroke={BDR + 'aa'} />
                <XAxis dataKey="date" tick={{ fill:DIM, fontSize:8 }} interval={5} />
                <YAxis tick={{ fill:DIM, fontSize:8 }} domain={['auto', 'auto']} tickFormatter={(v) => '$' + v} width={56} />
                <Tooltip content={<TooltipCard />} />
                <Line type="monotone" dataKey="bUpper" stroke="#47556988" dot={false} strokeDasharray="3 3" strokeWidth={1} name="BB Upper" />
                <Line type="monotone" dataKey="bLower" stroke="#47556988" dot={false} strokeDasharray="3 3" strokeWidth={1} name="BB Lower" />
                <Area type="monotone" dataKey="c" stroke={score.score >= 58 ? '#4ade80' : '#ef4444'} fill="url(#pg)" dot={false} strokeWidth={2} name="Close" />
                <Line type="monotone" dataKey="e8" stroke="#4ade80" dot={false} strokeWidth={1.5} strokeDasharray="5 3" name="EMA 8" />
                <Line type="monotone" dataKey="e21" stroke="#fbbf24" dot={false} strokeWidth={1.5} name="EMA 21" />
                <Line type="monotone" dataKey="e50" stroke="#a78bfa" dot={false} strokeWidth={1} strokeDasharray="4 2" name="EMA 50" />
                <ReferenceLine y={plan.sl} stroke="#ef444466" strokeDasharray="5 3" label={{ value:'Stop', fill:'#ef4444', fontSize:8 }} />
                <ReferenceLine y={plan.t1} stroke="#4ade8066" strokeDasharray="5 3" label={{ value:'T1', fill:'#4ade80', fontSize:8 }} />
                <ReferenceLine y={plan.t2} stroke="#00ffa366" strokeDasharray="5 3" label={{ value:'T2', fill:'#00ffa3', fontSize:8 }} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          <div style={{ background:CARD, border:`1px solid ${BDR}`, borderRadius:10, padding:'11px 12px' }}>
            <div style={{ fontSize:9, color:DIM, marginBottom:6 }}>Volume</div>
            <ResponsiveContainer width="100%" height={90}>
              <BarChart data={disp} margin={{ top:2, right:8, left:0, bottom:0 }}>
                <CartesianGrid strokeDasharray="2 3" stroke={BDR + '55'} />
                <XAxis dataKey="date" tick={{ fill:DIM, fontSize:7 }} interval={5} />
                <YAxis tick={{ fill:DIM, fontSize:7 }} width={42} tickFormatter={(v) => (v / 1e6).toFixed(0) + 'M'} />
                <Tooltip content={<TooltipCard />} />
                <Bar dataKey="vol" name="Volume" fill={DIMR} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {tab === 'osc' && (
        <div style={{ display:'flex', flexDirection:'column', gap:8 }}>
          <div style={{ background:CARD, border:`1px solid ${BDR}`, borderRadius:10, padding:'11px 12px' }}>
            <div style={{ fontSize:9, color:DIM, marginBottom:6 }}>RSI(14)</div>
            <ResponsiveContainer width="100%" height={95}>
              <AreaChart data={disp.filter((d) => d.rsi != null)}>
                <CartesianGrid strokeDasharray="2 3" stroke={BDR + '55'} />
                <XAxis dataKey="date" tick={{ fill:DIM, fontSize:7 }} interval={5} />
                <YAxis domain={[0, 100]} tick={{ fill:DIM, fontSize:7 }} width={24} />
                <Tooltip content={<TooltipCard />} />
                <ReferenceLine y={70} stroke="#ef444466" strokeDasharray="3 2" />
                <ReferenceLine y={30} stroke="#4ade8066" strokeDasharray="3 2" />
                <Area type="monotone" dataKey="rsi" stroke="#a78bfa" fill="#a78bfa22" dot={false} strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <div style={{ background:CARD, border:`1px solid ${BDR}`, borderRadius:10, padding:'11px 12px' }}>
            <div style={{ fontSize:9, color:DIM, marginBottom:6 }}>MACD Histogram</div>
            <ResponsiveContainer width="100%" height={95}>
              <ComposedChart data={disp.filter((d) => d.macdHist != null)}>
                <CartesianGrid strokeDasharray="2 3" stroke={BDR + '55'} />
                <XAxis dataKey="date" tick={{ fill:DIM, fontSize:7 }} interval={5} />
                <YAxis tick={{ fill:DIM, fontSize:7 }} width={34} />
                <Tooltip content={<TooltipCard />} />
                <ReferenceLine y={0} stroke={DIM} />
                <Bar dataKey="macdHist" fill="#4ade80" />
                <Line type="monotone" dataKey="macdLine" stroke={BLU} dot={false} strokeWidth={1.2} />
                <Line type="monotone" dataKey="macdSig" stroke="#fbbf24" dot={false} strokeWidth={1.2} strokeDasharray="3 2" />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:8 }}>
            <div style={{ background:CARD, border:`1px solid ${BDR}`, borderRadius:10, padding:'11px 12px' }}>
              <div style={{ fontSize:9, color:DIM, marginBottom:8 }}>Latest Oscillators</div>
              {[
                ['Stoch %K', last?.stochK],
                ['Stoch %D', last?.stochD],
                ['Williams %R', last?.willR],
                ['ATR(14)', last?.atr],
              ].map(([label, val]) => (
                <div key={label} style={{ display:'flex', justifyContent:'space-between', padding:'5px 0', borderBottom:`1px solid ${BDR}22` }}>
                  <span style={{ fontSize:10, color:DIM }}>{label}</span>
                  <span style={{ fontSize:10, color:TXT, fontWeight:700 }}>{val == null ? '—' : Number(val).toFixed(2)}</span>
                </div>
              ))}
            </div>
            <div style={{ background:CARD, border:`1px solid ${BDR}`, borderRadius:10, padding:'11px 12px' }}>
              <div style={{ fontSize:9, color:DIM, marginBottom:8 }}>Trend / Levels</div>
              {[
                ['SuperTrend', last?.stTrend === 1 ? 'Bullish' : 'Bearish'],
                ['SuperTrend Line', last?.stLevel],
                ['Donchian Upper', last?.dcUp],
                ['Donchian Lower', last?.dcLo],
              ].map(([label, val]) => (
                <div key={label} style={{ display:'flex', justifyContent:'space-between', padding:'5px 0', borderBottom:`1px solid ${BDR}22` }}>
                  <span style={{ fontSize:10, color:DIM }}>{label}</span>
                  <span style={{ fontSize:10, color:TXT, fontWeight:700 }}>{typeof val === 'number' ? val.toFixed(2) : (val || '—')}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'news' && (
        <div style={{ background:CARD, border:`1px solid ${BDR}`, borderRadius:10, padding:'12px 14px' }}>
          <div style={{ fontSize:9, color:DIM, textTransform:'uppercase', letterSpacing:1.5, marginBottom:10 }}>Latest News — {stock.t}</div>
          <NewsList items={news} />
        </div>
      )}

      {tab === 'ai' && (
        <div style={{ background:CARD, border:'1px solid #38bdf833', borderRadius:10, padding:'13px 14px' }}>
          <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:10, flexWrap:'wrap', gap:6 }}>
            <div style={{ fontSize:9, color:DIM, textTransform:'uppercase', letterSpacing:1.5 }}>🤖 AI Swing Analysis — {stock.t}</div>
            <button onClick={runAI} disabled={loadingAI} style={{ background:'#0f2540', border:`1px solid ${BLU}`, color:BLU, padding:'5px 13px', borderRadius:6, cursor:loadingAI?'not-allowed':'pointer', fontFamily:'monospace', fontSize:10, fontWeight:700, opacity:loadingAI?0.5:1 }}>{loadingAI ? 'Analyzing...' : '↻ Analyze'}</button>
          </div>
          {loadingAI ? (
            <div style={{ display:'flex', alignItems:'center', gap:8, color:DIM, fontSize:11 }}>Running AI summary...</div>
          ) : (
            <div style={{ fontSize:11, color:'#b0c4de', lineHeight:1.85, whiteSpace:'pre-wrap' }}>{aiCache[stock.t] || 'Click Analyze for a news-aware technical summary.'}</div>
          )}
        </div>
      )}
    </div>
  );
}

export default function Home() {
  const [quotes, setQuotes] = useState({});
  const [news, setNews] = useState({});
  const [series, setSeries] = useState({});
  const [status, setStatus] = useState('loading-history');
  const [lastUpdate, setLastUpdate] = useState(null);
  const [selected, setSelected] = useState('NVDA');
  const [sort, setSort] = useState('score');
  const [aiCache, setAiCache] = useState({});
  const fetching = useRef(false);

  const loadHistory = useCallback(async () => {
    try {
      const results = await Promise.all(
        STOCKS.map(async (s) => {
          const r = await fetch(`/api/candles?symbol=${s.t}&resolution=D&days=260`);
          const j = await r.json();
          if (!r.ok || !j.ok) throw new Error(j.error || `Failed candles for ${s.t}`);
          return [s.t, { bars: j.data, inds: buildIndicators(j.data) }];
        })
      );
      setSeries(Object.fromEntries(results));
      setStatus('history-ready');
    } catch (e) {
      console.error(e);
      setStatus('error');
    }
  }, []);

  const refreshLive = useCallback(async () => {
    if (fetching.current) return;
    fetching.current = true;
    setStatus((prev) => (prev === 'loading-history' ? prev : 'fetching-live'));
    try {
      const tickers = STOCKS.map((s) => s.t);
      const [qr, nr] = await Promise.all([
        fetch(`/api/quotes?tickers=${tickers.join(',')}`),
        fetch(`/api/news?tickers=${tickers.join(',')}`),
      ]);
      const qj = await qr.json();
      const nj = await nr.json();
      if (!qr.ok || !qj.ok) throw new Error(qj.error || 'Quotes failed');
      if (!nr.ok || !nj.ok) throw new Error(nj.error || 'News failed');
      setQuotes(qj.data || {});
      setNews(nj.data || {});
      setLastUpdate(new Date());
      setStatus('live');
    } catch (e) {
      console.error(e);
      setStatus('error');
    }
    fetching.current = false;
  }, []);

  useEffect(() => { loadHistory(); }, [loadHistory]);
  useEffect(() => {
    if (!Object.keys(series).length) return;
    refreshLive();
    const id = setInterval(refreshLive, 15000);
    const newsId = setInterval(refreshLive, 120000);
    return () => { clearInterval(id); clearInterval(newsId); };
  }, [series, refreshLive]);

  const mergedSeries = useMemo(() => {
    const out = {};
    for (const s of STOCKS) {
      const base = series[s.t];
      if (!base) continue;
      const p = getLivePrice(quotes[s.t], null);
      if (!p) { out[s.t] = base; continue; }
      const bars = base.bars.slice();
      if (bars.length) {
        const last = bars[bars.length - 1];
        bars[bars.length - 1] = {
          ...last,
          c: +p.toFixed(2),
          h: Math.max(last.h, p),
          l: Math.min(last.l, p),
        };
      }
      out[s.t] = { bars, inds: buildIndicators(bars) };
    }
    return out;
  }, [series, quotes]);

  const metrics = useMemo(() => {
    const out = {};
    for (const s of STOCKS) {
      const ser = mergedSeries[s.t];
      const inds = ser?.inds || [];
      const price = getLivePrice(quotes[s.t], inds.at(-1)?.c ?? 0);
      out[s.t] = {
        score: calcScore(inds).score,
        rr: getPlan(s, inds, price).rr,
      };
    }
    return out;
  }, [mergedSeries, quotes]);

  const sorted = useMemo(() => {
    return [...STOCKS].sort((a, b) => {
      if (sort === 'score') return (metrics[b.t]?.score ?? 0) - (metrics[a.t]?.score ?? 0);
      if (sort === 'change') return getLiveChangePct(quotes[b.t], 0) - getLiveChangePct(quotes[a.t], 0);
      if (sort === 'rr') return (metrics[b.t]?.rr ?? 0) - (metrics[a.t]?.rr ?? 0);
      if (sort === 'vol') return (mergedSeries[b.t]?.bars?.at(-1)?.vol ?? 0) - (mergedSeries[a.t]?.bars?.at(-1)?.vol ?? 0);
      return 0;
    });
  }, [sort, metrics, quotes, mergedSeries]);

  const sel = STOCKS.find((s) => s.t === selected) || STOCKS[0];
  const selSeries = mergedSeries[sel.t];

  return (
    <div style={{ background:BG, minHeight:'100vh', fontFamily:"'Courier New',Courier,monospace", color:TXT, padding:'11px 10px' }}>
      <style>{`
        @keyframes pulse{0%,100%{opacity:1}50%{opacity:.2}}
        ::-webkit-scrollbar{width:4px}
        ::-webkit-scrollbar-track{background:${BG}}
        ::-webkit-scrollbar-thumb{background:${DIMR};border-radius:3px}
      `}</style>

      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', flexWrap:'wrap', gap:8, marginBottom:9 }}>
        <div>
          <div style={{ display:'flex', alignItems:'center', gap:8 }}>
            <div style={{ width:8, height:8, borderRadius:'50%', background:status === 'live' ? '#00ffa3' : status.includes('loading') || status.includes('fetching') ? '#fbbf24' : '#475569', boxShadow:status === 'live' ? '0 0 8px #00ffa3' : 'none', animation:'pulse 2s infinite' }} />
            <span style={{ fontSize:15, fontWeight:800, color:TXT, letterSpacing:1 }}>SWING TRADER PRO</span>
            <span style={{ fontSize:8, color:DIM, letterSpacing:1 }}>REAL CANDLES · LIVE QUOTES · NEWS · AI READY</span>
          </div>
          <div style={{ fontSize:8, color:DIMR, marginTop:2 }}>
            {status === 'loading-history' ? 'Loading real historical candles...' :
             status === 'fetching-live' ? 'Refreshing live quotes + news...' :
             status === 'live' ? `✓ Live · ${Object.keys(quotes).length}/${STOCKS.length} quotes · ${lastUpdate?.toLocaleTimeString()} · quotes refresh 15s · news refresh 2m` :
             '⚠ Check FINNHUB_API_KEY or API limits'}
          </div>
        </div>
        <div style={{ display:'flex', gap:4, flexWrap:'wrap' }}>
          <button onClick={refreshLive} disabled={status === 'fetching-live'} style={{ background:'#0f2540', border:`1px solid ${BLU}`, color:BLU, padding:'4px 11px', borderRadius:5, cursor:'pointer', fontFamily:'monospace', fontSize:9, opacity: status === 'fetching-live' ? 0.5 : 1 }}>↻ Refresh</button>
          {[['score','⬆ Setup'],['change','% Today'],['rr','R/R'],['vol','Volume']].map(([id,l]) => (
            <button key={id} onClick={() => setSort(id)} style={{ background: sort === id ? '#0f2540' : 'none', border:`1px solid ${sort === id ? BLU : BDR}`, color: sort === id ? BLU : DIM, padding:'4px 9px', borderRadius:5, cursor:'pointer', fontFamily:'monospace', fontSize:9 }}>{l}</button>
          ))}
        </div>
      </div>

      <div style={{ display:'grid', gridTemplateColumns:'minmax(220px,280px) 1fr', gap:8, alignItems:'start' }}>
        <div style={{ display:'flex', flexDirection:'column', gap:5, maxHeight:'calc(100vh - 130px)', overflowY:'auto', paddingRight:2 }}>
          {sorted.map((s) => (
            <MiniCard key={s.t}
              stock={s}
              live={quotes[s.t]}
              series={mergedSeries[s.t]}
              selected={selected === s.t}
              onClick={() => setSelected(s.t)}
            />
          ))}
        </div>

        <div style={{ position:'sticky', top:11, maxHeight:'calc(100vh - 22px)', overflowY:'auto' }}>
          {selSeries ? (
            <Detail stock={sel} live={quotes[sel.t]} series={selSeries} news={news[sel.t] || []} aiCache={aiCache} setAiCache={setAiCache} />
          ) : (
            <div style={{ background:CARD, border:`1px solid ${BDR}`, borderRadius:10, padding:14, color:DIM }}>Loading selected ticker…</div>
          )}
        </div>
      </div>

      <div style={{ marginTop:10, textAlign:'center', fontSize:7, color:DIMR }}>
        Data: Finnhub quotes + company news + daily candles · Indicators: EMA / RSI / MACD / ATR / Stoch / Williams %R / Bollinger / Donchian / SuperTrend / Fib
      </div>
    </div>
  );
}

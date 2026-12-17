/* Own chart: Lightweight Charts + drawing tools whose drawings are kept in localStorage per instrument. */
window.OwnChart = (() => {
'use strict';
const LW = window.LightweightCharts;
const DKEY = 'trade-terminal:draw:v1';

const IVS = [
  {id:'1',   l:'1dk',  b:'1m',  td:'1min',  s:60},
  {id:'5',   l:'5dk',  b:'5m',  td:'5min',  s:300},
  {id:'15',  l:'15dk', b:'15m', td:'15min', s:900},
  {id:'60',  l:'1sa',  b:'1h',  td:'1h',    s:3600},
  {id:'240', l:'4sa',  b:'4h',  td:'4h',    s:14400},
  {id:'D',   l:'1G',   b:'1d',  td:'1day',  s:86400},
];
const IND = [['vol','Hacim'], ['ema20','EMA 20'], ['ema50','EMA 50'], ['sma200','SMA 200'], ['bb','Bollinger 20,2'], ['rsi','RSI 14'], ['macd','MACD 12,26,9']];
const COLORS = ['#2f7cf6', '#ef5350', '#26a69a', '#e0a030', '#ab47bc', '#8b94a3'];
const FIB = [[0,'#8b94a3'], [0.236,'#ef5350'], [0.382,'#e0a030'], [0.5,'#26a69a'], [0.618,'#2f7cf6'], [0.786,'#ab47bc'], [1,'#8b94a3']];
const I = p => `<svg viewBox="0 0 24 24">${p}</svg>`;
const TOOLS = [
  ['cursor', 'İmleç',        I('<path d="M5 3l6 16 2.5-6.5L20 10z"/>')],
  ['trend',  'Trend çizgisi', I('<path d="M4 20L20 4"/><circle cx="4" cy="20" r="2"/><circle cx="20" cy="4" r="2"/>')],
  ['hline',  'Yatay seviye', I('<path d="M2 12h20"/><circle cx="12" cy="12" r="2"/>')],
  ['rect',   'Kutu',         I('<rect x="4" y="6" width="16" height="12" rx="1"/>')],
  ['fib',    'Fibonacci',    I('<path d="M3 5h18M3 10h18M3 14h18M3 19h18"/>')],
  ['text',   'Metin',        I('<path d="M5 6V4h14v2M12 4v16M9 20h6"/>')],
];

let H = null; // live instance

/* ---------- drawing storage ---------- */
function loadAll() { try { return JSON.parse(localStorage.getItem(DKEY) || '{}') || {}; } catch { return {}; } }
function saveAll(all) { try { localStorage.setItem(DKEY, JSON.stringify(all)); } catch {} }

/* ---------- indicators ---------- */
function sma(v, n) { const o = []; let s = 0; for (let i = 0; i < v.length; i++) { s += v[i]; if (i >= n) s -= v[i - n]; o.push(i >= n - 1 ? s / n : NaN); } return o; }
function ema(v, n) { const o = [], k = 2 / (n + 1); let e = NaN; for (let i = 0; i < v.length; i++) { if (i === n - 1) { let s = 0; for (let j = 0; j < n; j++) s += v[j]; e = s / n; } else if (i >= n) e = v[i] * k + e * (1 - k); o.push(i >= n - 1 ? e : NaN); } return o; }
function rsi(v, n = 14) {
  const o = [NaN]; let g = 0, l = 0;
  for (let i = 1; i < v.length; i++) {
    const d = v[i] - v[i - 1], up = Math.max(d, 0), dn = Math.max(-d, 0);
    if (i <= n) { g += up; l += dn; if (i === n) { g /= n; l /= n; o.push(l ? 100 - 100 / (1 + g / l) : 100); } else o.push(NaN); }
    else { g = (g * (n - 1) + up) / n; l = (l * (n - 1) + dn) / n; o.push(l ? 100 - 100 / (1 + g / l) : 100); }
  }
  return o;
}
function stdev(v, n, m) { return v.map((_, i) => { if (i < n - 1) return NaN; let s = 0; for (let j = i - n + 1; j <= i; j++) s += (v[j] - m[i]) ** 2; return Math.sqrt(s / n); }); }

/* ---------- helpers ---------- */
const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const offCache = new Map();
function tzOff(t, tz) { // seconds east of UTC for tz at time t
  const k = tz + Math.floor(t / 3600); if (offCache.has(k)) return offCache.get(k);
  const p = {}; new Intl.DateTimeFormat('en-US', {timeZone:tz, hourCycle:'h23', year:'numeric', month:'numeric', day:'numeric', hour:'numeric', minute:'numeric', second:'numeric'})
    .formatToParts(new Date(t * 1000)).forEach(x => p[x.type] = x.value);
  const v = (Date.UTC(+p.year, p.month - 1, +p.day, +p.hour, +p.minute, +p.second) / 1000) - Math.floor(t);
  offCache.set(k, v); return v;
}
const tdDate = t => new Date(t * 1000).toISOString().slice(0, 19).replace('T', ' ');
function parseTD(s) { const [d, h = '00:00:00'] = s.split(' '); const [y, m, dd] = d.split('-').map(Number); const [hh, mm, ss] = h.split(':').map(Number); return Date.UTC(y, m - 1, dd, hh, mm, ss || 0) / 1000; }
function esc(v) { return String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }

/* ---------- data sources ---------- */
async function fetchBars(o, iv, endT, signal) {
  const inst = o.inst;
  if (inst.dsrc === 'binance') {
    const q = `symbol=${encodeURIComponent(inst.dsym)}&interval=${iv.b}&limit=1000${endT ? `&endTime=${endT * 1000 - 1}` : ''}`;
    let err;
    for (const host of ['https://api.binance.com', 'https://data-api.binance.vision']) {
      try {
        const r = await fetch(`${host}/api/v3/klines?${q}`, {signal});
        if (!r.ok) throw new Error('HTTP ' + r.status);
        const j = await r.json();
        return j.map(k => ({t: k[0] / 1000, o: +k[1], h: +k[2], l: +k[3], c: +k[4], v: +k[5]}));
      } catch (e) { if (e.name === 'AbortError') throw e; err = e; }
    }
    throw {code: 'net', msg: 'Binance verisine ulaşılamadı. (' + (err?.message || '') + ')'};
  }
  if (!o.key) throw {code: 'nokey'};
  const p = new URLSearchParams({symbol: inst.dsym, interval: iv.td, outputsize: endT ? '500' : '1000', timezone: 'UTC', apikey: o.key, format: 'JSON'});
  if (endT) p.set('end_date', tdDate(endT - 1));
  let j;
  try { j = await (await fetch('https://api.twelvedata.com/time_series?' + p, {signal})).json(); }
  catch (e) { if (e.name === 'AbortError') throw e; throw {code: 'net', msg: 'Twelve Data sunucusuna ulaşılamadı.'}; }
  if (j.status === 'error') {
    if (endT && /no data/i.test(j.message || '')) return [];
    throw {code: j.code === 401 ? 'badkey' : j.code === 429 ? 'limit' : j.code === 403 || j.code === 404 ? 'plan' : 'td', msg: j.message || 'Bilinmeyen hata'};
  }
  return (j.values || []).map(v => ({t: parseTD(v.datetime), o: +v.open, h: +v.high, l: +v.low, c: +v.close, v: v.volume != null ? +v.volume : undefined}))
    .filter(b => isFinite(b.o)).sort((a, b) => a.t - b.t);
}

/* ---------- mount ---------- */
function mount(host, o) {
  destroy();
  const iv = IVS.find(x => x.id === o.interval) || IVS[2];
  const h = H = {host, o, iv, bars: [], series: [], sel: null, tool: 'cursor', pend: null, drag: null, hist: [], alive: true, ac: new AbortController(), hasMore: true, loadingOld: false};
  const all = loadAll();
  h.draw = Array.isArray(all[o.inst.id]) ? all[o.inst.id] : [];

  host.innerHTML = `<div class="own">
    <div class="otop scroll">
      <div class="ivs">${IVS.map(x => `<button data-iv="${x.id}" aria-pressed="${x.id === iv.id}">${x.l}</button>`).join('')}</div>
      <button class="obtn" data-act="ind">İndikatör</button>
      <button class="obtn ic" data-act="undo" title="Geri al" aria-label="Geri al">${I('<path d="M9 14L4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>')}</button>
    </div>
    <div class="obody">
      <div class="otools">
        ${TOOLS.map(([id, n, ic]) => `<button data-tool="${id}" title="${n}" aria-label="${n}" aria-pressed="${id === 'cursor'}">${ic}</button>`).join('')}
        <i></i>
        <button data-act="magnet" title="Mıknatıs (fiyata yapıştır)" aria-label="Mıknatıs" aria-pressed="${!!o.magnet}">${I('<path d="M6 3v8a6 6 0 0 0 12 0V3"/><path d="M6 7h4M14 7h4"/>')}</button>
        <button data-act="clear" title="Bu sembolün tüm çizimlerini sil" aria-label="Tüm çizimleri sil">${I('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>')}</button>
      </div>
      <div class="obox">
        <div class="olw"></div>
        <canvas class="oov"></canvas>
        <div class="olg"></div>
        <div class="osel" hidden></div>
        <div class="omenu" hidden>${IND.map(([id, n]) => `<label><input type="checkbox" value="${id}" ${o.ind.includes(id) ? 'checked' : ''}>${n}</label>`).join('')}</div>
        <div class="omsg" hidden></div>
      </div>
    </div>
  </div>`;
  const $ = s => host.querySelector(s);
  h.box = $('.obox'); h.ov = $('.oov'); h.ctx = h.ov.getContext('2d'); h.lg = $('.olg'); h.selBar = $('.osel'); h.msg = $('.omsg'); h.menu = $('.omenu');

  const dark = document.documentElement.dataset.theme !== 'light';
  h.c = {bg: css('--bg'), line: css('--line'), ink: css('--ink'), mute: css('--mute'), acc: css('--acc'), up: '#26a69a', dn: '#ef5350', grid: dark ? 'rgba(42,49,60,.55)' : 'rgba(214,220,228,.7)'};
  const chart = h.chart = LW.createChart($('.olw'), {
    autoSize: true,
    layout: {background: {type: 'solid', color: h.c.bg}, textColor: h.c.mute, fontSize: 11, attributionLogo: true, panes: {separatorColor: h.c.line, separatorHoverColor: h.c.line}},
    grid: {vertLines: {color: h.c.grid}, horzLines: {color: h.c.grid}},
    rightPriceScale: {borderColor: h.c.line},
    timeScale: {borderColor: h.c.line, timeVisible: iv.s < 86400, secondsVisible: false, rightOffset: 6},
    crosshair: {mode: LW.CrosshairMode.Normal},
    localization: {locale: 'tr-TR'},
  });
  const dec = o.inst.dec;
  h.candle = chart.addSeries(LW.CandlestickSeries, {
    upColor: h.c.up, downColor: h.c.dn, wickUpColor: h.c.up, wickDownColor: h.c.dn, borderVisible: false,
    priceFormat: {type: 'price', precision: dec, minMove: 1 / 10 ** dec},
  });

  /* events */
  const need = () => { if (!h.raf) h.raf = requestAnimationFrame(() => { h.raf = 0; render(); }); };
  h.need = need;
  chart.timeScale().subscribeVisibleLogicalRangeChange(r => { need(); if (r && r.from < 15) loadOlder(); });
  chart.subscribeCrosshairMove(p => { legend(p); need(); });
  h.ro = new ResizeObserver(() => { sizeCanvas(); need(); });
  h.ro.observe(h.box);
  for (const ev of ['wheel', 'touchmove', 'pointermove']) h.box.addEventListener(ev, need, {passive: true});
  h.box.addEventListener('pointerdown', onCursorDown, true);
  h.ov.addEventListener('pointerdown', onDrawDown);
  h.onMove = e => onMove(e); h.onUp = e => onUp(e);
  addEventListener('pointermove', h.onMove); addEventListener('pointerup', h.onUp); addEventListener('pointercancel', h.onUp);
  h.onKey = e => {
    if (e.target.closest?.('input,textarea')) return;
    if (e.key === 'Escape') setTool('cursor');
    if ((e.key === 'Delete' || e.key === 'Backspace') && h.sel) { e.preventDefault(); removeSel(); }
    if ((e.ctrlKey || e.metaKey) && e.key === 'z') { e.preventDefault(); undo(); }
  };
  addEventListener('keydown', h.onKey);
  h.onVis = () => { if (!document.hidden && h.o.inst.dsrc !== 'binance') poll(); };
  document.addEventListener('visibilitychange', h.onVis);

  host.querySelector('.otop').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.iv && b.dataset.iv !== h.iv.id) { o.onChange?.({interval: b.dataset.iv}); mount(host, {...o, interval: b.dataset.iv}); }
    else if (b.dataset.act === 'ind') { h.menu.hidden = !h.menu.hidden; }
    else if (b.dataset.act === 'undo') undo();
  });
  h.menu.addEventListener('change', () => {
    o.ind = [...h.menu.querySelectorAll('input:checked')].map(i => i.value);
    o.onChange?.({ind: o.ind}); applyInd();
  });
  host.querySelector('.otools').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.tool) setTool(b.dataset.tool === h.tool && b.dataset.tool !== 'cursor' ? 'cursor' : b.dataset.tool);
    else if (b.dataset.act === 'magnet') { o.magnet = !o.magnet; b.setAttribute('aria-pressed', o.magnet); o.onChange?.({magnet: o.magnet}); }
    else if (b.dataset.act === 'clear') {
      if (!h.draw.length) return;
      if (!confirm(`${o.inst.name} grafiğindeki ${h.draw.length} çizimin hepsi silinsin mi?`)) return;
      snap(); h.draw = []; h.sel = null; persist(); selBar(); need();
    }
  });
  h.selBar.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || !h.sel) return;
    const d = h.sel;
    if (b.dataset.act === 'color') { snap(); d.color = COLORS[(COLORS.indexOf(d.color) + 1) % COLORS.length]; persist(); selBar(); need(); }
    if (b.dataset.act === 'edit') { const t = prompt('Metin', d.text || ''); if (t != null && t.trim()) { snap(); d.text = t.trim(); persist(); need(); } }
    if (b.dataset.act === 'del') removeSel();
    if (b.dataset.act === 'close') { h.sel = null; selBar(); need(); }
  });
  h.msg.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.act === 'retry') load();
    else o.onAction?.(b.dataset.act);
  });

  sizeCanvas();
  load();
}

function destroy() {
  const h = H; if (!h) return;
  h.alive = false; h.ac.abort();
  clearInterval(h.pollT); clearTimeout(h.wsT);
  if (h.ws) { h.ws.onclose = null; h.ws.close(); }
  removeEventListener('pointermove', h.onMove); removeEventListener('pointerup', h.onUp); removeEventListener('pointercancel', h.onUp);
  removeEventListener('keydown', h.onKey); document.removeEventListener('visibilitychange', h.onVis);
  h.ro.disconnect(); cancelAnimationFrame(h.raf);
  try { h.chart.remove(); } catch {}
  h.host.innerHTML = '';
  H = null;
}

/* ---------- data ---------- */
function showMsg(html) { const h = H; h.msg.innerHTML = html; h.msg.hidden = !html; }
function errMsg(e) {
  const n = esc(H.o.inst.name);
  const tvBtn = '<button class="btn" data-act="tv">TradingView grafiğini aç</button>';
  if (e.code === 'nokey') return `<p><b>${n}</b> verisi için ücretsiz bir Twelve Data anahtarı gerekiyor.</p><p>Ayarlar → <b>Veri anahtarı</b> bölümünde nasıl alınacağı yazıyor (2 dakika).</p><div class="row"><button class="btn pri" data-act="settings">Ayarlara git</button>${tvBtn}</div>`;
  if (e.code === 'badkey') return `<p>Twelve Data anahtarı geçersiz görünüyor. Ayarlar'dan kontrol edin.</p><div class="row"><button class="btn pri" data-act="settings">Ayarlara git</button>${tvBtn}</div>`;
  if (e.code === 'limit') return `<p>Twelve Data ücretsiz kullanım sınırına ulaşıldı (dakikada 8, günde 800 istek). Biraz sonra tekrar deneyin.</p><div class="row"><button class="btn pri" data-act="retry">Tekrar dene</button>${tvBtn}</div>`;
  if (e.code === 'plan') return `<p><b>${n}</b> (${esc(H.o.inst.dsym)}) verisi Twelve Data'nın ücretsiz planında yok.</p><p>Bu sembol için TradingView grafiğini kullanın ya da Ayarlar'dan başka bir veri sembolü deneyin.</p><div class="row">${tvBtn}<button class="btn" data-act="settings">Ayarlar</button></div>`;
  return `<p>Veri alınamadı: ${esc(e.msg || e.message || e)}</p><div class="row"><button class="btn pri" data-act="retry">Tekrar dene</button>${tvBtn}</div>`;
}
const toC = b => ({time: ct(b.t), open: b.o, high: b.h, low: b.l, close: b.c});
function ct(t) { const h = H; return h.iv.s >= 86400 ? t : t + tzOff(t, h.o.tz || 'Etc/UTC'); }

async function load() {
  const h = H; if (!h) return;
  showMsg('<p class="muted">Yükleniyor…</p>');
  clearInterval(h.pollT); if (h.ws) { h.ws.onclose = null; h.ws.close(); h.ws = null; }
  try {
    const bars = await fetchBars(h.o, h.iv, 0, h.ac.signal);
    if (!h.alive || H !== h) return;
    if (!bars.length) throw {code: 'td', msg: 'Boş veri döndü.'};
    h.bars = bars; h.hasMore = true;
    h.candle.setData(bars.map(toC));
    applyInd(); showMsg(''); legend(); live(); h.need();
  } catch (e) {
    if (e?.name === 'AbortError' || !h.alive) return;
    showMsg(errMsg(e));
  }
}
async function loadOlder() {
  const h = H; if (!h || h.loadingOld || !h.hasMore || !h.bars.length) return;
  h.loadingOld = true;
  try {
    const older = (await fetchBars(h.o, h.iv, h.bars[0].t, h.ac.signal)).filter(b => b.t < h.bars[0].t);
    if (!h.alive) return;
    if (!older.length) { h.hasMore = false; return; }
    const ts = h.chart.timeScale(), r = ts.getVisibleLogicalRange();
    h.bars = older.concat(h.bars);
    h.candle.setData(h.bars.map(toC)); applyInd();
    if (r) ts.setVisibleLogicalRange({from: r.from + older.length, to: r.to + older.length});
    h.need();
  } catch { h.hasMore = false; }
  finally { h.loadingOld = false; }
}
function upsert(b) {
  const h = H, a = h.bars, n = a.length;
  if (!n || b.t > a[n - 1].t) a.push(b);
  else if (b.t === a[n - 1].t) a[n - 1] = b;
  else { const i = a.findIndex(x => x.t === b.t); if (i >= 0) a[i] = b; else return; }
  h.candle.update(toC(b));
}
let indT;
function tick() { const h = H; clearTimeout(indT); indT = setTimeout(() => { if (H === h) { updInd(); legend(); h.need(); } }, 250); }
function live() {
  const h = H;
  if (h.o.inst.dsrc === 'binance') {
    const path = `/ws/${h.o.inst.dsym.toLowerCase()}@kline_${h.iv.b}`;
    let tries = 0;
    const open = () => {
      if (!h.alive) return;
      const ws = h.ws = new WebSocket((tries % 2 ? 'wss://data-stream.binance.vision' : 'wss://stream.binance.com:9443') + path);
      ws.onopen = () => { tries = 0; dot(true); };
      ws.onmessage = ev => { try { const k = JSON.parse(ev.data).k; if (k) { upsert({t: k.t / 1000, o: +k.o, h: +k.h, l: +k.l, c: +k.c, v: +k.v}); tick(); } } catch {} };
      ws.onclose = () => { dot(false); if (h.alive) { tries++; h.wsT = setTimeout(open, Math.min(30000, 1000 * 2 ** Math.min(tries, 5))); } };
    };
    open();
  } else {
    dot(true);
    h.pollT = setInterval(poll, 60000);
  }
}
async function poll() {
  const h = H; if (!h || document.hidden || !h.bars.length) return;
  try {
    const p = new URLSearchParams({symbol: h.o.inst.dsym, interval: h.iv.td, outputsize: '3', timezone: 'UTC', apikey: h.o.key});
    const j = await (await fetch('https://api.twelvedata.com/time_series?' + p, {signal: h.ac.signal})).json();
    if (!h.alive || j.status === 'error') { dot(false); return; }
    (j.values || []).map(v => ({t: parseTD(v.datetime), o: +v.open, h: +v.high, l: +v.low, c: +v.close, v: v.volume != null ? +v.volume : undefined}))
      .sort((a, b) => a.t - b.t).forEach(upsert);
    dot(true); tick();
  } catch { dot(false); }
}
function dot(on) { const h = H; if (h) { h.liveOn = on; legend(); } }

/* ---------- indicators ---------- */
function applyInd() {
  const h = H, chart = h.chart;
  h.series.forEach(s => { try { chart.removeSeries(s.s); } catch {} });
  h.series = [];
  for (let i = chart.panes().length - 1; i > 0; i--) { try { chart.removePane(i); } catch {} }
  const ind = h.o.ind, hasVol = h.bars.some(b => b.v > 0);
  const line = (key, color, pane = 0, extra = {}) => {
    const s = chart.addSeries(LW.LineSeries, {color, lineWidth: 1.5, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false, ...extra}, pane);
    h.series.push({key, s}); return s;
  };
  if (ind.includes('vol') && hasVol) {
    const s = chart.addSeries(LW.HistogramSeries, {priceScaleId: 'vol', priceFormat: {type: 'volume'}, priceLineVisible: false, lastValueVisible: false}, 0);
    s.priceScale().applyOptions({scaleMargins: {top: 0.82, bottom: 0}});
    h.series.push({key: 'vol', s});
  }
  if (ind.includes('ema20')) line('ema20', '#e0a030');
  if (ind.includes('ema50')) line('ema50', '#ab47bc');
  if (ind.includes('sma200')) line('sma200', '#ef5350', 0, {lineWidth: 2});
  if (ind.includes('bb')) { line('bbU', '#2f7cf6'); line('bbM', 'rgba(47,124,246,.5)'); line('bbL', '#2f7cf6'); }
  let pane = 1;
  if (ind.includes('rsi')) {
    const s = line('rsi', '#ab47bc', pane, {lastValueVisible: true, priceFormat: {type: 'price', precision: 1, minMove: 0.1}});
    for (const v of [70, 30]) s.createPriceLine({price: v, color: h.c.mute, lineWidth: 1, lineStyle: 2, axisLabelVisible: false});
    pane++;
  }
  if (ind.includes('macd')) {
    const p = {type: 'price', precision: h.o.inst.dec, minMove: 1 / 10 ** h.o.inst.dec};
    const hs = chart.addSeries(LW.HistogramSeries, {priceLineVisible: false, lastValueVisible: false, priceFormat: p}, pane);
    h.series.push({key: 'macdH', s: hs});
    line('macd', '#2f7cf6', pane, {priceFormat: p}); line('macdS', '#e0a030', pane, {priceFormat: p});
  }
  const panes = chart.panes();
  panes.forEach((p, i) => p.setStretchFactor(i ? 1 : 3));
  updInd();
}
function updInd() {
  const h = H; if (!h.series.length) return;
  const b = h.bars, c = b.map(x => x.c), t = b.map(x => ct(x.t));
  const put = (key, vals, map) => {
    const s = h.series.find(x => x.key === key); if (!s) return;
    s.s.setData(vals.map((v, i) => isFinite(v) ? (map ? map(v, i) : {time: t[i], value: v}) : {time: t[i]}));
  };
  put('vol', b.map(x => x.v ?? NaN), (v, i) => ({time: t[i], value: v, color: b[i].c >= b[i].o ? 'rgba(38,166,154,.45)' : 'rgba(239,83,80,.45)'}));
  put('ema20', ema(c, 20)); put('ema50', ema(c, 50)); put('sma200', sma(c, 200));
  if (h.series.some(x => x.key === 'bbM')) { const m = sma(c, 20), sd = stdev(c, 20, m); put('bbM', m); put('bbU', m.map((v, i) => v + 2 * sd[i])); put('bbL', m.map((v, i) => v - 2 * sd[i])); }
  put('rsi', rsi(c));
  if (h.series.some(x => x.key === 'macd')) {
    const e12 = ema(c, 12), e26 = ema(c, 26), m = c.map((_, i) => e12[i] - e26[i]);
    const first = m.findIndex(isFinite), sg = new Array(Math.max(first, 0)).fill(NaN).concat(ema(m.slice(Math.max(first, 0)), 9));
    put('macd', m); put('macdS', sg);
    put('macdH', m.map((v, i) => v - sg[i]), (v, i) => ({time: t[i], value: v, color: v >= 0 ? 'rgba(38,166,154,.6)' : 'rgba(239,83,80,.6)'}));
  }
}

/* ---------- legend ---------- */
function legend(p) {
  const h = H; if (!h || !h.bars.length) { if (h) h.lg.innerHTML = `<b>${esc(h.o.inst.name)}</b> · ${h.iv.l}`; return; }
  let i = h.bars.length - 1;
  if (p && p.logical != null && p.point) i = Math.max(0, Math.min(h.bars.length - 1, Math.round(p.logical)));
  const b = h.bars[i], prev = h.bars[i - 1] || b, d = h.o.inst.dec;
  const f = v => v.toLocaleString('tr-TR', {minimumFractionDigits: d, maximumFractionDigits: d});
  const ch = b.c - prev.c, pct = prev.c ? ch / prev.c * 100 : 0, cls = ch >= 0 ? 'up-t' : 'dn-t';
  const src = h.o.inst.dsrc === 'binance' ? 'Binance' : 'Twelve Data';
  h.lg.innerHTML = `<div><b>${esc(h.o.inst.name)}</b> · ${h.iv.l} · ${src} <i class="${h.liveOn ? 'on' : ''}" title="${h.liveOn ? 'canlı' : 'bağlantı yok'}"></i></div>
    <div class="ohlc">A <span class="${cls}">${f(b.o)}</span> Y <span class="${cls}">${f(b.h)}</span> D <span class="${cls}">${f(b.l)}</span> K <span class="${cls}">${f(b.c)}</span> <span class="${cls}">${ch >= 0 ? '+' : ''}${f(ch)} (${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%)</span></div>`;
}

/* ---------- coordinates ---------- */
function tToL(t) {
  const a = H.bars, n = a.length, s = H.iv.s;
  if (!n) return 0;
  if (t <= a[0].t) return (t - a[0].t) / s;
  if (t >= a[n - 1].t) return n - 1 + (t - a[n - 1].t) / s;
  let lo = 0, hi = n - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (a[m].t <= t) lo = m; else hi = m; }
  return lo + (t - a[lo].t) / (a[hi].t - a[lo].t);
}
function lToT(l) {
  const a = H.bars, n = a.length, s = H.iv.s;
  if (l <= 0) return a[0].t + l * s;
  if (l >= n - 1) return a[n - 1].t + (l - (n - 1)) * s;
  const i = Math.floor(l); return a[i].t + (l - i) * (a[i + 1].t - a[i].t);
}
function scaleX() { const ts = H.chart.timeScale(), a = ts.logicalToCoordinate(0), b = ts.logicalToCoordinate(1); return a == null || b == null ? null : [a, b - a]; }
function xy(pt) { const k = scaleX(); const y = H.candle.priceToCoordinate(pt.p); return k && y != null ? {x: k[0] + tToL(pt.t) * k[1], y} : null; }
function lOfX(x) { const k = scaleX(); return k ? (x - k[0]) / k[1] : 0; }
function toPt(x, y, snapOk = true) {
  const h = H; let l = lOfX(x), p = h.candle.coordinateToPrice(y);
  if (h.o.magnet && snapOk && h.bars.length) {
    const i = Math.max(0, Math.min(h.bars.length - 1, Math.round(l))), b = h.bars[i];
    l = i;
    p = [b.o, b.h, b.l, b.c].reduce((best, v) => Math.abs(h.candle.priceToCoordinate(v) - y) < Math.abs(h.candle.priceToCoordinate(best) - y) ? v : best, b.c);
  }
  return {t: Math.round(lToT(l)), p};
}

/* ---------- canvas ---------- */
function sizeCanvas() {
  const h = H, r = h.box.getBoundingClientRect(), dpr = devicePixelRatio || 1;
  h.ov.width = Math.round(r.width * dpr); h.ov.height = Math.round(r.height * dpr);
  h.ov.style.width = r.width + 'px'; h.ov.style.height = r.height + 'px';
  h.dpr = dpr;
}
function area() { const h = H; return {w: h.chart.timeScale().width(), h: h.chart.panes()[0]?.getHeight() || h.box.clientHeight, ps: h.chart.priceScale('right').width()}; }
const alpha = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };
function fmtP(p) { const d = H.o.inst.dec; return p.toLocaleString('tr-TR', {minimumFractionDigits: d, maximumFractionDigits: d}); }

function render() {
  const h = H; if (!h || !h.bars.length) { if (h) h.ctx.clearRect(0, 0, h.ov.width, h.ov.height); return; }
  const g = h.ctx, A = area();
  g.setTransform(h.dpr, 0, 0, h.dpr, 0, 0);
  g.clearRect(0, 0, h.ov.width, h.ov.height);
  g.save(); g.beginPath(); g.rect(0, 0, A.w + A.ps, A.h); g.clip();
  g.lineCap = 'round'; g.font = '12px -apple-system,system-ui,sans-serif';
  for (const d of h.draw) drawOne(g, d, A, d === h.sel);
  g.restore();
}
function label(g, x, y, text, bg, fg = '#fff') {
  const w = g.measureText(text).width + 10;
  g.fillStyle = bg; g.beginPath(); g.roundRect ? g.roundRect(x, y - 9, w, 18, 3) : g.rect(x, y - 9, w, 18); g.fill();
  g.fillStyle = fg; g.textBaseline = 'middle'; g.fillText(text, x + 5, y);
}
function handle(g, x, y, col) { g.beginPath(); g.arc(x, y, 6, 0, 7); g.fillStyle = H.c.bg; g.fill(); g.lineWidth = 2; g.strokeStyle = col; g.stroke(); }
function drawOne(g, d, A, sel) {
  const col = d.color, P = d.pts.map(xy);
  if (P.some(p => !p)) return;
  g.strokeStyle = col; g.lineWidth = sel ? 2.5 : 1.8; g.setLineDash([]);
  if (d.type === 'trend') {
    g.beginPath(); g.moveTo(P[0].x, P[0].y); g.lineTo(P[1].x, P[1].y); g.stroke();
    if (sel) P.forEach(p => handle(g, p.x, p.y, col));
  } else if (d.type === 'hline') {
    g.beginPath(); g.moveTo(0, P[0].y); g.lineTo(A.w, P[0].y); g.stroke();
    label(g, A.w + 1, P[0].y, fmtP(d.pts[0].p), col);
    if (sel) handle(g, A.w - 30, P[0].y, col);
  } else if (d.type === 'rect') {
    const x = Math.min(P[0].x, P[1].x), y = Math.min(P[0].y, P[1].y), w = Math.abs(P[1].x - P[0].x), hh = Math.abs(P[1].y - P[0].y);
    g.fillStyle = alpha(col, 0.15); g.fillRect(x, y, w, hh); g.strokeRect(x, y, w, hh);
    if (sel) [[P[0].x, P[0].y], [P[1].x, P[1].y], [P[0].x, P[1].y], [P[1].x, P[0].y]].forEach(([a, b]) => handle(g, a, b, col));
  } else if (d.type === 'fib') {
    const x0 = Math.min(P[0].x, P[1].x), x1 = Math.max(P[0].x, P[1].x), p0 = d.pts[0].p, p1 = d.pts[1].p;
    g.lineWidth = 1.2;
    FIB.forEach(([lv, c], k) => {
      const pr = p1 + (p0 - p1) * lv, y = H.candle.priceToCoordinate(pr);
      if (y == null) return;
      if (k < FIB.length - 1) { const y2 = H.candle.priceToCoordinate(p1 + (p0 - p1) * FIB[k + 1][0]); if (y2 != null) { g.fillStyle = alpha(c, 0.07); g.fillRect(x0, Math.min(y, y2), x1 - x0, Math.abs(y2 - y)); } }
      g.strokeStyle = c; g.beginPath(); g.moveTo(x0, y); g.lineTo(x1, y); g.stroke();
      g.fillStyle = c; g.textBaseline = 'bottom'; g.fillText(`${lv} (${fmtP(pr)})`, x0 + 3, y - 2);
    });
    g.strokeStyle = alpha(col, 0.6); g.setLineDash([4, 4]); g.beginPath(); g.moveTo(P[0].x, P[0].y); g.lineTo(P[1].x, P[1].y); g.stroke(); g.setLineDash([]);
    if (sel) P.forEach(p => handle(g, p.x, p.y, col));
  } else if (d.type === 'text') {
    g.font = '600 14px -apple-system,system-ui,sans-serif'; g.textBaseline = 'middle';
    const w = g.measureText(d.text).width;
    g.fillStyle = alpha(H.c.bg.startsWith('#') ? H.c.bg : '#000000', 0.7); g.fillRect(P[0].x - 4, P[0].y - 11, w + 8, 22);
    g.fillStyle = col; g.fillText(d.text, P[0].x, P[0].y);
    if (sel) { g.strokeStyle = col; g.lineWidth = 1; g.strokeRect(P[0].x - 4, P[0].y - 11, w + 8, 22); }
    g.font = '12px -apple-system,system-ui,sans-serif';
  }
}

/* ---------- hit testing ---------- */
function segDist(px, py, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, L = dx * dx + dy * dy;
  const t = L ? Math.max(0, Math.min(1, ((px - a.x) * dx + (py - a.y) * dy) / L)) : 0;
  return Math.hypot(px - (a.x + t * dx), py - (a.y + t * dy));
}
function hit(x, y, touch) {
  const h = H, tol = touch ? 16 : 8, A = area();
  const list = h.sel ? [h.sel, ...h.draw.filter(d => d !== h.sel).reverse()] : [...h.draw].reverse();
  for (const d of list) {
    const P = d.pts.map(xy); if (P.some(p => !p)) continue;
    if (d === h.sel) {
      const hs = d.type === 'hline' ? [{x: A.w - 30, y: P[0].y}] : d.type === 'rect' ? [P[0], P[1], {x: P[0].x, y: P[1].y}, {x: P[1].x, y: P[0].y}] : d.type === 'text' ? [] : P;
      for (let k = 0; k < hs.length; k++) if (Math.hypot(x - hs[k].x, y - hs[k].y) < tol + 4) return {d, k};
    }
    let ok = false;
    if (d.type === 'trend') ok = segDist(x, y, P[0], P[1]) < tol;
    else if (d.type === 'hline') ok = Math.abs(y - P[0].y) < tol && x < A.w + A.ps;
    else if (d.type === 'rect' || d.type === 'fib') {
      const x0 = Math.min(P[0].x, P[1].x) - tol, x1 = Math.max(P[0].x, P[1].x) + tol, y0 = Math.min(P[0].y, P[1].y) - tol, y1 = Math.max(P[0].y, P[1].y) + tol;
      ok = x > x0 && x < x1 && y > y0 && y < y1;
    } else if (d.type === 'text') {
      h.ctx.font = '600 14px -apple-system,system-ui,sans-serif';
      const w = h.ctx.measureText(d.text).width; ok = x > P[0].x - 6 && x < P[0].x + w + 6 && Math.abs(y - P[0].y) < 14;
    }
    if (ok) return {d, k: -1};
  }
  return null;
}

/* ---------- interaction ---------- */
function pos(e) { const r = H.box.getBoundingClientRect(); return {x: e.clientX - r.left, y: e.clientY - r.top}; }
function lockChart(on) { H.chart.applyOptions({handleScroll: !on, handleScale: !on}); }
function setTool(t) {
  const h = H; if (!h) return;
  if (h.pend) { h.draw = h.draw.filter(d => d !== h.pend); h.hist.pop(); h.pend = null; }
  h.tool = t;
  h.host.querySelectorAll('[data-tool]').forEach(b => b.setAttribute('aria-pressed', b.dataset.tool === t));
  h.ov.classList.toggle('on', t !== 'cursor');
  if (t !== 'cursor') { h.sel = null; selBar(); }
  h.need();
}
function snap() { const h = H; h.hist.push(JSON.stringify(h.draw)); if (h.hist.length > 60) h.hist.shift(); }
function undo() { const h = H; if (!h || !h.hist.length) return; h.draw = JSON.parse(h.hist.pop()); h.sel = null; persist(); selBar(); h.need(); }
function persist() { const all = loadAll(); all[H.o.inst.id] = H.draw; saveAll(all); }
function removeSel() { const h = H; snap(); h.draw = h.draw.filter(d => d !== h.sel); h.sel = null; persist(); selBar(); h.need(); }
function selBar() {
  const h = H, d = h.sel;
  h.selBar.hidden = !d;
  if (!d) return;
  h.selBar.innerHTML = `<button data-act="color" aria-label="Renk değiştir"><span style="background:${d.color}"></span>Renk</button>
    ${d.type === 'text' ? '<button data-act="edit">Düzenle</button>' : ''}
    <button data-act="del" class="dn-t">Sil</button><button data-act="close" aria-label="Seçimi kapat">✕</button>`;
}

function onCursorDown(e) {
  const h = H; if (!h || h.tool !== 'cursor' || e.button > 0) return;
  if (e.target.closest('.osel,.omsg,.omenu')) return;
  h.menu.hidden = true;
  const p = pos(e), r = hit(p.x, p.y, e.pointerType === 'touch');
  if (!r) { if (h.sel) { h.sel = null; selBar(); h.need(); } return; }
  e.preventDefault(); e.stopPropagation();
  lockChart(true);
  const changed = h.sel !== r.d; h.sel = r.d; if (changed) selBar();
  h.drag = {d: r.d, k: r.k, sx: p.x, sy: p.y, l0: lOfX(p.x), p0: h.candle.coordinateToPrice(p.y), orig: r.d.pts.map(q => ({...q})), moved: false, snapped: false};
  h.need();
}
function onDrawDown(e) {
  const h = H; if (!h || h.tool === 'cursor') return;
  e.preventDefault(); h.ov.setPointerCapture?.(e.pointerId);
  const p = pos(e), pt = toPt(p.x, p.y), col = {hline: '#e0a030', fib: '#8b94a3'}[h.tool] || '#2f7cf6';
  if (h.pend) { h.pend.pts[1] = pt; h.drag = {d: h.pend, k: 1, creating: true}; return; }
  if (h.tool === 'hline' || h.tool === 'text') {
    let text;
    if (h.tool === 'text') { text = prompt('Metin'); if (!text || !text.trim()) { setTool('cursor'); return; } }
    snap();
    const d = {id: Date.now().toString(36), type: h.tool, pts: [pt], color: col, ...(text ? {text: text.trim()} : {})};
    h.draw.push(d); persist(); setTool('cursor'); h.sel = d; selBar(); h.need(); return;
  }
  snap();
  const d = {id: Date.now().toString(36), type: h.tool, pts: [pt, {...pt}], color: col};
  h.draw.push(d);
  h.drag = {d, k: 1, creating: true, sx: p.x, sy: p.y};
  h.need();
}
function onMove(e) {
  const h = H; if (!h) return;
  const dr = h.drag || (h.pend && {d: h.pend, k: 1, creating: true});
  if (!dr) return;
  const p = pos(e);
  if (dr.creating) { dr.d.pts[1] = toPt(p.x, p.y); h.need(); return; }
  if (!dr.moved && Math.hypot(p.x - dr.sx, p.y - dr.sy) < 3) return;
  if (!dr.moved) { snap(); dr.moved = true; }
  const d = dr.d;
  if (dr.k >= 0) {
    const q = toPt(p.x, p.y);
    if (d.type === 'hline') d.pts[0].p = q.p;
    else if (d.type === 'rect' && dr.k > 1) { // corner handles mix both points
      if (dr.k === 2) { d.pts[0].t = q.t; d.pts[1].p = q.p; } else { d.pts[1].t = q.t; d.pts[0].p = q.p; }
    } else d.pts[dr.k] = q;
  } else {
    const dl = lOfX(p.x) - dr.l0, dp = h.candle.coordinateToPrice(p.y) - dr.p0;
    d.pts = dr.orig.map(q => ({t: Math.round(lToT(tToL(q.t) + dl)), p: q.p + dp}));
  }
  h.need();
}
function onUp(e) {
  const h = H; if (!h || !h.drag) return;
  const dr = h.drag; h.drag = null;
  if (dr.creating) {
    const a = xy(dr.d.pts[0]), b = xy(dr.d.pts[1]);
    if (!h.pend && a && b && Math.hypot(a.x - b.x, a.y - b.y) < 6) { h.pend = dr.d; return; } // tap: wait for second tap
    h.pend = null; persist(); setTool('cursor'); h.sel = dr.d; selBar(); h.need(); return;
  }
  lockChart(false);
  if (dr.moved) persist();
  h.need();
}

return {
  mount, destroy, IVS,
  exportAll: () => loadAll(),
  importAll(obj) { if (!obj || typeof obj !== 'object') return 0; const all = loadAll(); let n = 0; for (const [k, v] of Object.entries(obj)) if (Array.isArray(v)) { const ids = new Set((all[k] || []).map(d => d.id)); all[k] = (all[k] || []).concat(v.filter(d => d && d.pts && !ids.has(d.id))); n += v.length; } saveAll(all); return n; },
  count: id => (loadAll()[id] || []).length,
};
})();

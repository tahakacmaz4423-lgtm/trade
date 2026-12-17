{
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const KEY = 'trade-terminal:v1';
const TV = 'https://s3.tradingview.com/external-embedding/embed-widget-';

/* ---------- defaults ---------- */
const DEF_INST = [
  {id:'BTC', name:'BTCUSDT', tv:'BINANCE:BTCUSDT', contract:1,      pip:1,      lotStep:0.001, lev:10,  unit:'BTC', dec:2, dsrc:'binance', dsym:'BTCUSDT'},
  {id:'EUR', name:'EURUSD',  tv:'FX:EURUSD',       contract:100000, pip:0.0001, lotStep:0.01,  lev:100, unit:'lot', dec:5, dsrc:'td', dsym:'EUR/USD'},
  {id:'XAU', name:'XAUUSD',  tv:'OANDA:XAUUSD',    contract:100,    pip:0.1,    lotStep:0.01,  lev:100, unit:'lot', dec:2, dsrc:'td', dsym:'XAU/USD'},
  {id:'NAS', name:'NAS100',  tv:'OANDA:NAS100USD', contract:1,      pip:1,      lotStep:0.01,  lev:20,  unit:'lot', dec:1, dsrc:'td', dsym:'NDX'},
];
const STUDIES = [
  ['STD;EMA', 'EMA'], ['STD;SMA', 'SMA'], ['STD;RSI', 'RSI'], ['STD;MACD', 'MACD'],
  ['STD;Bollinger_Bands', 'Bollinger'], ['STD;VWAP', 'VWAP'], ['STD;Stochastic_RSI', 'Stoch RSI'], ['STD;Average_True_Range', 'ATR'],
];
const DEF_SET = {theme:'dark', tz:'Europe/Istanbul', interval:'15', studies:[], tdKey:'', ownInd:['vol','ema20','ema50'], magnet:false};

/* ---------- state ---------- */
let S = load();
function load() {
  let d = {};
  try { d = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { d = {}; }
  const set = {...DEF_SET, ...(d.set || {})};
  set.inst = DEF_INST.map(i => ({...i, ...((d.set?.inst || []).find(x => x.id === i.id) || {}), id:i.id, unit:i.unit, dsrc:i.dsrc}));
  return {
    set,
    journal: Array.isArray(d.journal) ? d.journal : [],
    ui: {tab:'chart', layout:1, active:0, panes:['BTC','EUR','XAU','NAS'], ta:'BTC', jf:'ALL', oiv:'15', ...(d.ui || {}), modes:{BTC:'own', EUR:'own', XAU:'own', NAS:'tv', ...(d.ui?.modes || {})}},
    calc: {inst:'EUR', bal:'1000', risk:'1', mode:'pct', entry:'', sl:'', tp:'', lev:'', ...(d.calc || {})},
  };
}
let saveT;
function save() { clearTimeout(saveT); saveT = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} }, 150); }
const inst = id => S.set.inst.find(i => i.id === id) || S.set.inst[0];

/* ---------- number helpers ---------- */
function num(v) {
  let s = String(v ?? '').trim().replace(/\s/g, '');
  if (!s) return NaN;
  if (s.includes(',') && s.includes('.')) s = s.lastIndexOf(',') > s.lastIndexOf('.') ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  else s = s.replace(',', '.');
  return Number(s);
}
const ok = n => Number.isFinite(n);
const fmt = (n, d = 2) => ok(n) ? n.toLocaleString('tr-TR', {minimumFractionDigits:d, maximumFractionDigits:d}) : '–';
const usd = (n, sign) => ok(n) ? (sign && n > 0 ? '+' : n < 0 ? '−' : '') + '$' + fmt(Math.abs(n)) : '–';
const decOf = step => Math.max(0, -Math.floor(Math.log10(step) + 1e-9));
const pnlCls = n => n > 0 ? 'up-t' : n < 0 ? 'dn-t' : '';

/* ---------- theme ---------- */
function applyTheme() {
  document.documentElement.dataset.theme = S.set.theme;
  $('meta[name=theme-color]').content = S.set.theme === 'light' ? '#f4f6f9' : '#161b22';
}

/* ---------- TradingView widget mount ---------- */
function mountTV(el, kind, cfg) {
  el.innerHTML = '<div class="loading">Yükleniyor…</div>';
  const box = document.createElement('div');
  box.className = 'tradingview-widget-container';
  const w = document.createElement('div');
  w.className = 'tradingview-widget-container__widget';
  box.append(w);
  const s = document.createElement('script');
  s.src = TV + kind + '.js';
  s.async = true;
  s.textContent = JSON.stringify(cfg);
  s.onerror = () => { el.innerHTML = '<div class="loading">Grafik yüklenemedi. İnternet bağlantısını kontrol edin.</div>'; };
  box.append(s);
  el.append(box);
  setTimeout(() => el.querySelector('.loading')?.remove(), 6000);
  const mo = new MutationObserver(() => { if (el.querySelector('iframe')) { el.querySelector('.loading')?.remove(); mo.disconnect(); } });
  mo.observe(el, {childList:true, subtree:true});
}
const tvTheme = () => S.set.theme === 'light' ? 'light' : 'dark';

/* ---------- navigation ---------- */
const TABS = [
  ['chart', 'Grafik', '<path d="M6 3v4M6 15v6M12 3v3M12 14v7M18 5v6M18 17v3"/><rect x="4" y="7" width="4" height="8" rx="1"/><rect x="10" y="6" width="4" height="8" rx="1"/><rect x="16" y="11" width="4" height="6" rx="1"/>'],
  ['market', 'Piyasa', '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'],
  ['calc', 'Hesap', '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8M8.5 11h.01M12 11h.01M15.5 11h.01M8.5 14.5h.01M12 14.5h.01M15.5 14.5h.01M8.5 18h.01M12 18h.01M15.5 18h.01"/>'],
  ['journal', 'Günlük', '<path d="M6 3h10a3 3 0 0 1 3 3v15H8a3 3 0 0 1-3-3V4a1 1 0 0 1 1-1z"/><path d="M9 8h6M9 12h6M5 18a3 3 0 0 1 3-3h11"/>'],
  ['settings', 'Ayarlar', '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>'],
];
$('#nav').innerHTML = TABS.map(([id, label, ic]) => `<button data-tab="${id}"><svg viewBox="0 0 24 24">${ic}</svg>${label}</button>`).join('');
$('#nav').addEventListener('click', e => { const b = e.target.closest('button'); if (b) setTab(b.dataset.tab); });
function setTab(t) {
  S.ui.tab = t;
  $('#app').dataset.tab = t;
  $$('#nav button').forEach(b => b.dataset.tab === t ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  if (t === 'market') openMarket();
  if (t === 'journal') renderJournal();
  if (t === 'calc') calc();
  save();
}

/* ---------- chart tab ---------- */
const LAYOUT_ICONS = {
  1: '<rect x="4" y="4" width="16" height="16" rx="2"/>',
  2: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M4 12h16"/>',
  4: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M4 12h16M12 4v16"/>',
};
function chartCfg(i, compact) {
  const I = inst(S.ui.panes[i]);
  const dark = S.set.theme !== 'light';
  return {
    autosize: true, symbol: I.tv, interval: S.set.interval, timezone: S.set.tz || 'Etc/UTC',
    theme: tvTheme(), style: '1', locale: 'tr',
    backgroundColor: dark ? '#0d1117' : '#ffffff', gridColor: dark ? 'rgba(42,49,60,0.5)' : 'rgba(214,220,228,0.6)',
    allow_symbol_change: true, hide_side_toolbar: compact, hide_top_toolbar: false, hide_legend: false,
    withdateranges: !compact, save_image: true, calendar: false, details: false, hotlist: false,
    studies: S.set.studies, support_host: 'https://www.tradingview.com',
  };
}
const ownOn = () => S.ui.layout === 1 && S.ui.modes[S.ui.panes[0]] === 'own';
function mountPane(i) {
  const el = $('#pc' + i);
  if (i === 0) OwnChart.destroy();
  if (el && i === 0 && ownOn()) {
    const I = inst(S.ui.panes[0]);
    OwnChart.mount(el, {
      inst: I, interval: S.ui.oiv, tz: S.set.tz, key: S.set.tdKey.trim(), ind: [...S.set.ownInd], magnet: S.set.magnet,
      onChange: c => { if (c.interval) S.ui.oiv = c.interval; if (c.ind) S.set.ownInd = c.ind; if ('magnet' in c) S.set.magnet = c.magnet; save(); },
      onAction: a => {
        if (a === 'tv') { S.ui.modes[I.id] = 'tv'; mountPane(0); renderChips(); save(); }
        if (a === 'settings') { setTab('settings'); $('#s-key').scrollIntoView({block:'center'}); $('#s-key').focus(); }
      },
    });
  } else if (el) mountTV(el, 'advanced-chart', chartCfg(i, S.ui.layout > 1));
  const h = $(`.ph[data-i="${i}"]`);
  if (h) h.textContent = inst(S.ui.panes[i]).name;
  $('#modeBtn').setAttribute('aria-pressed', ownOn());
}
function renderPanes() {
  const n = S.ui.layout;
  if (S.ui.active >= n) S.ui.active = 0;
  const p = $('#panes');
  p.dataset.n = n;
  OwnChart.destroy();
  p.innerHTML = Array.from({length:n}, (_, i) =>
    `<div class="pane${i === S.ui.active && n > 1 ? ' on' : ''}" data-i="${i}">${n > 1 ? `<button class="ph" data-i="${i}"></button>` : ''}<div class="pc" id="pc${i}"></div></div>`).join('');
  for (let i = 0; i < n; i++) mountPane(i);
  $('#layoutIcon').innerHTML = LAYOUT_ICONS[n];
  renderChips();
}
function renderChips() {
  const cur = S.ui.panes[S.ui.active];
  $('#chips').innerHTML = S.set.inst.map(I => `<button class="chip" data-id="${I.id}" aria-pressed="${I.id === cur}" aria-label="${esc(I.name)}">${I.id}</button>`).join('');
}
$('#chips').addEventListener('click', e => {
  const b = e.target.closest('.chip'); if (!b) return;
  if (S.ui.panes[S.ui.active] === b.dataset.id && S.ui.layout === 1) return;
  S.ui.panes[S.ui.active] = b.dataset.id;
  mountPane(S.ui.active); renderChips(); save();
});
$('#panes').addEventListener('click', e => {
  const h = e.target.closest('.ph'); if (!h) return;
  S.ui.active = +h.dataset.i;
  $$('.pane').forEach(p => p.classList.toggle('on', +p.dataset.i === S.ui.active));
  renderChips(); save();
});
$('#modeBtn').addEventListener('click', () => {
  const id = S.ui.panes[S.ui.active];
  if (S.ui.layout > 1) { S.ui.panes[0] = id; S.ui.active = 0; S.ui.layout = 1; S.ui.modes[id] = 'own'; renderPanes(); }
  else { S.ui.modes[id] = S.ui.modes[id] === 'own' ? 'tv' : 'own'; mountPane(0); }
  save();
});
$('#layoutBtn').addEventListener('click', () => {
  S.ui.layout = {1:2, 2:4, 4:1}[S.ui.layout] || 1;
  if (S.ui.layout === 1) S.ui.active = 0;
  renderPanes(); save();
});

/* ---------- market tab ---------- */
let marketReady = false;
function openMarket() {
  renderSessions();
  if (marketReady) return;
  marketReady = true;
  mountTV($('#w-tickers'), 'market-quotes', {
    width: '100%', height: '100%', showSymbolLogo: true, isTransparent: true, colorTheme: tvTheme(), locale: 'tr',
    symbolsGroups: [{name: 'Takip listesi', symbols: S.set.inst.map(I => ({name: I.tv, displayName: I.name}))}],
  });
  renderTA();
  mountTV($('#w-cal'), 'events', {
    colorTheme: tvTheme(), isTransparent: true, width: '100%', height: '100%', locale: 'tr',
    importanceFilter: '0,1', countryFilter: 'us,eu',
  });
}
function renderTA() {
  $('#taChips').innerHTML = S.set.inst.map(I => `<button class="chip" data-id="${I.id}" aria-pressed="${I.id === S.ui.ta}">${esc(I.name)}</button>`).join('');
  mountTV($('#w-ta'), 'technical-analysis', {
    interval: '1h', width: '100%', height: '100%', isTransparent: true, symbol: inst(S.ui.ta).tv,
    showIntervalTabs: true, displayMode: 'single', locale: 'tr', colorTheme: tvTheme(),
  });
}
$('#taChips').addEventListener('click', e => {
  const b = e.target.closest('.chip'); if (!b || b.dataset.id === S.ui.ta) return;
  S.ui.ta = b.dataset.id; renderTA(); save();
});

/* sessions: local opening hours in each market's own zone, so DST is handled */
const SESS = [
  {n:'Sidney',   tz:'Australia/Sydney', a:7,   b:16, c:'#8e7cc3'},
  {n:'Tokyo',    tz:'Asia/Tokyo',       a:9,   b:18, c:'#e06c9f'},
  {n:'Londra',   tz:'Europe/London',    a:8,   b:17, c:'#2f7cf6'},
  {n:'New York', tz:'America/New_York', a:8,   b:17, c:'#26a69a'},
  {n:'Nasdaq',   tz:'America/New_York', a:9.5, b:16, c:'#e0a030', cash:true},
];
function zparts(ms, tz) {
  const p = {};
  new Intl.DateTimeFormat('en-US', {timeZone:tz, hourCycle:'h23', year:'numeric', month:'numeric', day:'numeric', hour:'numeric', minute:'numeric', second:'numeric', weekday:'short'})
    .formatToParts(new Date(ms)).forEach(x => p[x.type] = x.value);
  return p;
}
function zoneTime(y, m, d, h, tz) { // wall-clock time in tz -> epoch ms
  const guess = Date.UTC(y, m - 1, d, Math.floor(h), Math.round((h % 1) * 60));
  const p = zparts(guess, tz);
  const off = Date.UTC(+p.year, p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - guess;
  return guess - off;
}
function occurrences(s, now) {
  const out = [];
  const p = zparts(now, s.tz);
  for (const k of [-1, 0, 1]) {
    const base = new Date(Date.UTC(+p.year, p.month - 1, +p.day + k));
    const wd = base.getUTCDay();
    if (wd === 0 || wd === 6) continue; // sessions run Mon–Fri in their own zone
    const y = base.getUTCFullYear(), m = base.getUTCMonth() + 1, d = base.getUTCDate();
    out.push([zoneTime(y, m, d, s.a, s.tz), zoneTime(y, m, d, s.b, s.tz)]);
  }
  return out;
}
function forexOpen(now) { // Sunday 17:00 NY -> Friday 17:00 NY
  const p = zparts(now, 'America/New_York');
  const wd = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].indexOf(p.weekday), h = +p.hour;
  if (wd === 6) return false;
  if (wd === 0) return h >= 17;
  if (wd === 5) return h < 17;
  return true;
}
const hm = ms => new Date(ms).toLocaleTimeString('tr-TR', {hour:'2-digit', minute:'2-digit', timeZone: S.set.tz || undefined});
function dur(ms) { const m = Math.round(ms / 60000); return m >= 60 ? `${Math.floor(m / 60)}sa ${m % 60}dk` : `${m}dk`; }
function dayStart(now) { // midnight of "today" in the chosen time zone
  const p = zparts(now, S.set.tz || 'Etc/UTC');
  return zoneTime(+p.year, +p.month, +p.day, 0, S.set.tz || 'Etc/UTC');
}
function renderSessions() {
  const now = Date.now(), d0 = dayStart(now), d1 = d0 + 864e5, fx = forexOpen(now);
  $('#clock').textContent = new Date(now).toLocaleString('tr-TR', {weekday:'short', hour:'2-digit', minute:'2-digit', timeZone: S.set.tz || undefined});
  $('#sessions').innerHTML = SESS.map(s => {
    const occ = occurrences(s, now);
    const cur = occ.find(([a, b]) => now >= a && now < b);
    const next = occ.filter(([a]) => a > now).sort((x, y) => x[0] - y[0])[0];
    const on = !!cur && (s.cash || fx);
    const show = cur || next || occ[occ.length - 1];
    const txt = on ? `<b>açık</b> · kapanışa ${dur(cur[1] - now)}` : next ? `açılışa ${dur(next[0] - now)}` : 'kapalı';
    return `<div class="ses${on ? ' on' : ''}"><i></i>${s.n}<small>${hm(show[0])}–${hm(show[1])} · ${txt}</small></div>`;
  }).join('') + `<div class="ses on"><i></i>BTC<small><b>7/24 açık</b></small></div>`;
  const pos = t => Math.min(100, Math.max(0, (t - d0) / 864e5 * 100));
  $('#sbar').innerHTML = SESS.map(s => {
    const segs = occurrences(s, now).filter(([a, b]) => b > d0 && a < d1)
      .map(([a, b]) => `<b style="left:${pos(a)}%;width:${pos(b) - pos(a)}%;background:${s.c}" title="${s.n} ${hm(a)}–${hm(b)}"></b>`).join('');
    return `<div class="srow" aria-label="${s.n}">${segs}</div>`;
  }).join('') + `<div class="now" style="left:${pos(now)}%"></div>`;
  $('#sessNote').textContent = (fx ? 'Forex piyasası açık. ' : 'Forex piyasası hafta sonu kapalı (Pazar 17:00 New York saatinde açılır). ')
    + `Çubuklar bugünün saatlerini ${S.set.tz || 'UTC'} saatiyle gösterir; renkler: Sidney, Tokyo, Londra, New York, Nasdaq nakit seansı.`;
}
setInterval(() => { if (S.ui.tab === 'market' && !document.hidden) renderSessions(); }, 30000);

/* ---------- calculator ---------- */
const CF = ['bal', 'risk', 'mode', 'entry', 'sl', 'tp', 'lev'];
function segHTML(cur) { return S.set.inst.map(I => `<button type="button" data-v="${I.id}" aria-pressed="${I.id === cur}">${esc(I.name)}</button>`).join(''); }
function fillCalc() {
  $('#c-inst-seg').innerHTML = segHTML(S.calc.inst);
  CF.forEach(k => $('#c-' + k).value = S.calc[k] ?? '');
  $('#c-lev').placeholder = inst(S.calc.inst).lev;
}
$('#c-inst-seg').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  S.calc.inst = b.dataset.v; S.calc.entry = S.calc.sl = S.calc.tp = S.calc.lev = '';
  fillCalc(); calc(); save();
});
$('#calcForm').addEventListener('input', e => { const k = e.target.id.slice(2); if (CF.includes(k)) { S.calc[k] = e.target.value; calc(); save(); } });
$('#calcForm').addEventListener('submit', e => e.preventDefault());
let lastCalc = null;
function calc() {
  const I = inst(S.calc.inst), c = S.calc, out = $('#calcOut');
  const bal = num(c.bal), r = num(c.risk), e = num(c.entry), sl = num(c.sl), tp = num(c.tp);
  const lev = ok(num(c.lev)) && num(c.lev) > 0 ? num(c.lev) : I.lev;
  lastCalc = null;
  const riskUsd = c.mode === 'usd' ? r : bal * r / 100;
  if (!ok(riskUsd) || riskUsd <= 0) { out.innerHTML = '<div class="msg">Bakiye ve risk değerini girin.</div>'; return; }
  if (!ok(e) || !ok(sl) || e <= 0) { out.innerHTML = `<div class="msg">Risk tutarı <b>${usd(riskUsd)}</b>. Lot hesabı için giriş ve stop loss fiyatlarını girin.</div>`; return; }
  const dist = Math.abs(e - sl);
  if (!dist) { out.innerHTML = '<div class="msg">Stop loss giriş fiyatıyla aynı olamaz.</div>'; return; }
  const dir = sl < e ? 1 : -1, ld = decOf(I.lotStep);
  const raw = riskUsd / (dist * I.contract);
  const lot = Math.floor(raw / I.lotStep + 1e-9) * I.lotStep;
  const realRisk = lot * dist * I.contract, notional = lot * I.contract * e;
  const isBtc = I.unit === 'BTC';
  let tpHTML = '', warn = '';
  if (ok(tp)) {
    const good = dir > 0 ? tp > e : tp < e;
    if (good) {
      const rr = Math.abs(tp - e) / dist;
      tpHTML = `<div class="kv"><span>TP kârı</span><b class="up-t">${usd(lot * Math.abs(tp - e) * I.contract, true)}</b><i>${fmt(Math.abs(tp - e) / I.pip, 1)} pip</i></div>
        <div class="kv"><span>Risk / ödül</span><b>1 : ${fmt(rr, 2)}</b><i>${rr >= 2 ? 'iyi oran' : rr >= 1 ? 'kabul edilebilir' : 'ödül riskten küçük'}</i></div>`;
    } else warn += `<div class="msg warn-t">TP, ${dir > 0 ? 'long' : 'short'} işlem için girişin ${dir > 0 ? 'üstünde' : 'altında'} olmalı.</div>`;
  }
  if (lot <= 0) warn += `<div class="msg warn-t">Bu risk için en küçük adım (${fmt(I.lotStep, ld)} ${isBtc ? 'BTC' : 'lot'}) bile fazla: ${usd(I.lotStep * dist * I.contract)} risk eder. Stopu daraltın veya riski artırın.</div>`;
  if (ok(bal) && notional / lev > bal) warn += `<div class="msg warn-t">Gerekli marjin bakiyeyi aşıyor.</div>`;
  lastCalc = {s: I.id, d: dir, e: c.entry, sl: c.sl, tp: ok(tp) ? c.tp : '', lot: lot > 0 ? fmt(lot, ld).replace(/\./g, '') : ''};
  out.innerHTML = `<div class="big">
    <div class="kv hero"><span>${isBtc ? 'Miktar' : 'Lot'} · <span class="${dir > 0 ? 'up-t' : 'dn-t'}" style="display:inline">${dir > 0 ? 'LONG' : 'SHORT'}</span></span>
      <b>${fmt(lot, ld)} ${isBtc ? 'BTC' : 'lot'}</b><i>hesaplanan ${fmt(raw, ld + 2)} · adım ${fmt(I.lotStep, ld)}</i></div>
    <div class="kv"><span>Risk</span><b class="dn-t">${usd(-realRisk)}</b><i>hedef ${usd(riskUsd)}${ok(bal) && bal > 0 ? ` · %${fmt(realRisk / bal * 100, 2)}` : ''}</i></div>
    <div class="kv"><span>Stop mesafesi</span><b>${fmt(dist / I.pip, 1)} pip</b><i>${fmt(dist, I.dec)} fiyat</i></div>
    ${tpHTML}
    <div class="kv"><span>1 pip değeri</span><b>${usd(I.pip * I.contract * lot)}</b><i>bu pozisyonda</i></div>
    <div class="kv"><span>Pozisyon büyüklüğü</span><b>${usd(notional)}</b><i>${fmt(lot * I.contract, isBtc ? 3 : 0)} ${isBtc ? 'BTC' : I.id === 'EUR' ? 'EUR' : I.id === 'XAU' ? 'ons' : 'kontrat'}</i></div>
    <div class="kv"><span>Gerekli marjin</span><b>${usd(notional / lev)}</b><i>1:${fmt(lev, 0)} kaldıraç</i></div>
  </div>${warn}
  <div class="row" style="margin-top:12px"><button class="btn pri" id="toJournal" ${lot > 0 ? '' : 'disabled'}>Günlüğe açık işlem olarak ekle</button></div>
  <p class="note">Kontrat: 1 lot = ${fmt(I.contract, 0)} birim, pip = ${I.pip}. Brokerınız farklıysa Ayarlar'dan düzeltin.</p>`;
}
$('#calcOut').addEventListener('click', e => {
  if (e.target.id !== 'toJournal' || !lastCalc) return;
  openTrade(null, {...lastCalc});
});

/* ---------- journal ---------- */
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const localNow = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };
function tradePnl(t) {
  if (ok(num(t.pnl))) return num(t.pnl);
  const x = num(t.x), e = num(t.e), lot = num(t.lot);
  if (!ok(x) || !ok(e) || !ok(lot)) return null;
  return (x - e) * t.d * lot * inst(t.s).contract;
}
function tradeR(t) {
  const x = num(t.x), e = num(t.e), sl = num(t.sl);
  if (!ok(x) || !ok(e) || !ok(sl) || e === sl) return null;
  return (x - e) * t.d / Math.abs(e - sl);
}
const isOpen = t => !ok(num(t.x)) && !ok(num(t.pnl));
function renderJournal() {
  const f = S.ui.jf;
  $('#jFilter').innerHTML = [['ALL', 'Tümü'], ...S.set.inst.map(I => [I.id, I.name])]
    .map(([id, n]) => `<button class="chip" data-id="${id}" aria-pressed="${id === f}">${esc(n)}</button>`).join('');
  const list = S.journal.filter(t => f === 'ALL' || t.s === f).sort((a, b) => String(b.t).localeCompare(String(a.t)));
  const closed = list.filter(t => !isOpen(t)).map(t => ({t, p: tradePnl(t) ?? 0, r: tradeR(t)}));
  const wins = closed.filter(c => c.p > 0), losses = closed.filter(c => c.p < 0);
  const net = closed.reduce((a, c) => a + c.p, 0);
  const gw = wins.reduce((a, c) => a + c.p, 0), gl = -losses.reduce((a, c) => a + c.p, 0);
  const rs = closed.map(c => c.r).filter(ok);
  const stat = (k, v, cls = '') => `<div class="kv"><span>${k}</span><b class="${cls}">${v}</b></div>`;
  $('#jStats').innerHTML =
    stat('Kapanan', `${closed.length}<i> / ${list.length - closed.length} açık</i>`) +
    stat('Kazanma', closed.length ? '%' + fmt(wins.length / closed.length * 100, 0) : '–') +
    stat('Net K/Z', usd(net, true), pnlCls(net)) +
    stat(rs.length ? 'Ort. R' : 'Kâr faktörü', rs.length ? fmt(rs.reduce((a, b) => a + b, 0) / rs.length, 2) + 'R' : gl ? fmt(gw / gl, 2) : '–');
  drawEquity(closed.slice().reverse());
  $('#jList').innerHTML = list.length ? list.map(t => {
    const I = inst(t.s), p = tradePnl(t), r = tradeR(t), open = isOpen(t);
    const when = t.t ? new Date(t.t).toLocaleString('tr-TR', {day:'2-digit', month:'short', hour:'2-digit', minute:'2-digit'}) : '';
    return `<button class="card trade" data-id="${esc(t.id)}">
      <span class="t1">${esc(I.name)} <span class="tag ${t.d > 0 ? 'up' : 'dn'}">${t.d > 0 ? 'LONG' : 'SHORT'}</span>${open ? '<span class="tag op">AÇIK</span>' : ''}${t.tag ? `<span class="t2">${esc(t.tag)}</span>` : ''}</span>
      <span class="pl ${open ? '' : pnlCls(p)}" style="grid-row:span 2">${open ? '–' : usd(p, true)}${ok(r) ? `<br><span class="t2">${r > 0 ? '+' : ''}${fmt(r, 2)}R</span>` : ''}</span>
      <span class="t2">${esc(when)} · ${esc(t.lot || '?')} ${I.unit === 'BTC' ? 'BTC' : 'lot'} · ${esc(t.e || '?')} → ${open ? (t.sl ? 'SL ' + esc(t.sl) : '…') : esc(t.x || '')}</span>
    </button>`;
  }).join('') : `<div class="empty">Henüz işlem yok. Üstteki <b>+ İşlem</b> düğmesiyle ya da hesaplayıcıdan ekleyin.</div>`;
}
let eqData = [];
function drawEquity(rows) {
  eqData = rows; const svg = $('#eq'), W = svg.clientWidth || 300, H = 110;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  if (rows.length < 2) { svg.innerHTML = ''; $('#eqNote').textContent = 'Sermaye eğrisi en az iki kapanan işlemle çizilir.'; return; }
  let c = 0; const pts = [0, ...rows.map(x => (c += x.p))];
  const mn = Math.min(...pts), mx = Math.max(...pts), span = mx - mn || 1;
  const X = i => i / (pts.length - 1) * (W - 4) + 2, Y = v => H - 6 - (v - mn) / span * (H - 12);
  const line = pts.map((v, i) => `${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join(' ');
  const col = c >= 0 ? 'var(--up)' : 'var(--dn)';
  svg.innerHTML = `<line x1="0" x2="${W}" y1="${Y(0)}" y2="${Y(0)}" stroke="var(--line)" stroke-dasharray="4 4"/>
    <polygon points="${X(0)},${Y(0)} ${line} ${X(pts.length - 1)},${Y(0)}" fill="${col}" opacity=".12"/>
    <polyline points="${line}" fill="none" stroke="${col}" stroke-width="2" stroke-linejoin="round"/>`;
  $('#eqNote').textContent = `Sermaye eğrisi · ${rows.length} kapanan işlem · tepe ${usd(mx)} · dip ${usd(mn)}`;
}
const eqRO = new ResizeObserver(() => { if (S.ui.tab === 'journal') drawEquity(eqData); });
eqRO.observe($('#eq'));
$('#jFilter').addEventListener('click', e => { const b = e.target.closest('.chip'); if (!b) return; S.ui.jf = b.dataset.id; renderJournal(); save(); });
$('#jList').addEventListener('click', e => { const b = e.target.closest('.trade'); if (b) openTrade(b.dataset.id); });
$('#newTrade').addEventListener('click', () => openTrade(null));

/* trade dialog */
const dlg = $('#tradeDlg');
const TF = {time:'t', lot:'lot', entry:'e', sl:'sl', tp:'tp', exit:'x', pnl:'pnl', tag:'tag', note:'note'};
let editId = null, tDraft = null;
function openTrade(id, pre) {
  editId = id;
  const t = id ? S.journal.find(x => x.id === id) : null;
  tDraft = t ? {...t} : {s: S.ui.jf !== 'ALL' ? S.ui.jf : 'BTC', d: 1, t: localNow(), ...(pre || {})};
  $('#tradeTitle').textContent = t ? 'İşlemi düzenle' : 'Yeni işlem';
  $('#t-del').hidden = !t;
  Object.entries(TF).forEach(([f, k]) => $('#t-' + f).value = tDraft[k] ?? '');
  syncTradeSegs();
  dlg.showModal ? dlg.showModal() : dlg.setAttribute('open', '');
}
function syncTradeSegs() {
  $('#t-inst-seg').innerHTML = segHTML(tDraft.s);
  $$('#t-dir-seg button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.v === tDraft.d));
  $('#t-lot-l').firstChild.textContent = inst(tDraft.s).unit === 'BTC' ? 'Miktar (BTC)' : 'Lot';
  tradePreview();
}
function readTradeForm() { Object.entries(TF).forEach(([f, k]) => tDraft[k] = $('#t-' + f).value.trim()); }
function tradePreview() {
  readTradeForm();
  const auto = {...tDraft, pnl: ''}, p = tradePnl(auto), r = tradeR(auto);
  $('#t-pnl').placeholder = ok(p) ? 'otomatik: ' + usd(p, true) : 'otomatik';
  $('#t-calc').textContent = ok(p) ? `Hesaplanan sonuç: ${usd(p, true)}${ok(r) ? ` (${fmt(r, 2)}R)` : ''}. Komisyon/swap dahil gerçek sonucu K/Z alanına yazabilirsiniz.` : '';
}
$('#t-inst-seg').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; readTradeForm(); tDraft.s = b.dataset.v; syncTradeSegs(); });
$('#t-dir-seg').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; readTradeForm(); tDraft.d = +b.dataset.v; syncTradeSegs(); });
$('#tradeForm').addEventListener('input', tradePreview);
$('#t-cancel').addEventListener('click', () => dlg.close());
$('#t-del').addEventListener('click', () => {
  if (!confirm('Bu işlem silinsin mi?')) return;
  S.journal = S.journal.filter(t => t.id !== editId); save(); dlg.close(); renderJournal();
});
$('#tradeForm').addEventListener('submit', e => {
  e.preventDefault(); readTradeForm();
  if (!ok(num(tDraft.e))) { $('#t-entry').focus(); return; }
  if (editId) S.journal = S.journal.map(t => t.id === editId ? {...tDraft, id: editId} : t);
  else S.journal.push({...tDraft, id: uid()});
  save(); dlg.close();
  setTab('journal');
});

/* ---------- settings ---------- */
function renderSettings() {
  $('#s-theme').value = S.set.theme; $('#s-tz').value = S.set.tz; $('#s-interval').value = S.set.interval;
  $('#s-studies').innerHTML = STUDIES.map(([id, n]) => `<label><input type="checkbox" value="${id}" ${S.set.studies.includes(id) ? 'checked' : ''}>${n}</label>`).join('');
  $('#s-inst').innerHTML = S.set.inst.map(I => `<div class="card form inst" data-id="${I.id}">
    <h3>${esc(I.name)}</h3>
    <label class="full">TradingView sembolü<input data-k="tv" value="${esc(I.tv)}" autocapitalize="characters" spellcheck="false"></label>
    <label>Kontrat (1 lot)<input data-k="contract" inputmode="decimal" value="${esc(I.contract)}"></label>
    <label>Pip büyüklüğü<input data-k="pip" inputmode="decimal" value="${esc(I.pip)}"></label>
    <label>Lot adımı<input data-k="lotStep" inputmode="decimal" value="${esc(I.lotStep)}"></label>
    <label>Kaldıraç (1:x)<input data-k="lev" inputmode="decimal" value="${esc(I.lev)}"></label>
    ${I.dsrc === 'td' ? `<label class="full">Çizim grafiği veri sembolü (Twelve Data)<input data-k="dsym" value="${esc(I.dsym)}" spellcheck="false"></label>` : ''}
    <p class="note full">Kayıtlı çizim: ${OwnChart.count(I.id)}</p>
  </div>`).join('');
  $('#s-key').value = S.set.tdKey;
}
let chartsDirty = false;
function remountAll() { renderPanes(); marketReady = false; if (S.ui.tab === 'market') openMarket(); }
$('#s-theme').addEventListener('change', e => { S.set.theme = e.target.value; applyTheme(); remountAll(); save(); });
$('#s-interval').addEventListener('change', e => { S.set.interval = e.target.value; renderPanes(); save(); });
$('#s-tz').addEventListener('change', e => {
  const v = e.target.value.trim() || 'Europe/Istanbul';
  try { new Intl.DateTimeFormat('en', {timeZone: v}); S.set.tz = v; } catch { e.target.value = S.set.tz; return; }
  renderPanes(); save();
});
$('#s-studies').addEventListener('change', () => { S.set.studies = $$('#s-studies input:checked').map(i => i.value); renderPanes(); save(); });
$('#s-inst').addEventListener('change', e => {
  const k = e.target.dataset.k, I = inst(e.target.closest('.inst').dataset.id);
  if (k === 'tv') { const v = e.target.value.trim().toUpperCase(); if (!v) { e.target.value = I.tv; return; } I.tv = v; e.target.value = v; chartsDirty = true; }
  else if (k === 'dsym') { const v = e.target.value.trim().toUpperCase(); if (!v) { e.target.value = I.dsym; return; } I.dsym = v; e.target.value = v; chartsDirty = true; }
  else { const v = num(e.target.value); if (!ok(v) || v <= 0) { e.target.value = I[k]; return; } I[k] = v; }
  save(); calc();
});
$('#s-key').addEventListener('change', e => { S.set.tdKey = e.target.value.trim(); e.target.value = S.set.tdKey; chartsDirty = true; save(); });
$('#resetSet').addEventListener('click', () => {
  if (!confirm('Tüm ayarlar varsayılana dönsün mü? Günlük silinmez.')) return;
  S.set = {...DEF_SET, tdKey: S.set.tdKey, inst: DEF_INST.map(i => ({...i}))};
  applyTheme(); renderSettings(); fillCalc(); remountAll(); save();
});

/* export / import */
function download(name, text, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], {type}));
  a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
const stamp = () => localNow().slice(0, 10);
$('#expJson').addEventListener('click', () => download(`trade-gunluk-${stamp()}.json`, JSON.stringify({version:2, journal:S.journal, drawings:OwnChart.exportAll(), set:{...S.set, tdKey:''}}, null, 2), 'application/json'));
$('#expCsv').addEventListener('click', () => {
  const q = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const rows = [['Tarih','Sembol','Yön','Lot','Giriş','SL','TP','Çıkış','K/Z $','R','Etiket','Not']];
  S.journal.slice().sort((a, b) => String(a.t).localeCompare(String(b.t))).forEach(t => {
    const p = tradePnl(t), r = tradeR(t);
    rows.push([t.t, inst(t.s).name, t.d > 0 ? 'Long' : 'Short', t.lot, t.e, t.sl, t.tp, t.x, ok(p) ? p.toFixed(2) : '', ok(r) ? r.toFixed(2) : '', t.tag, t.note]);
  });
  download(`trade-gunluk-${stamp()}.csv`, '\ufeff' + rows.map(r => r.map(q).join(';')).join('\r\n'), 'text/csv');
});
$('#impJson').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try {
    const d = JSON.parse(await f.text());
    const j = Array.isArray(d) ? d : Array.isArray(d.journal) ? d.journal : [];
    if (!Array.isArray(d) && !Array.isArray(d.journal) && !d.drawings) throw 0;
    const nd = d.drawings ? OwnChart.importAll(d.drawings) : 0;
    const clean = j.filter(t => t && typeof t === 'object' && S.set.inst.some(I => I.id === t.s)).map(t => ({...t, id: String(t.id || uid()), d: +t.d === -1 ? -1 : 1}));
    const ids = new Set(S.journal.map(t => t.id));
    const add = clean.filter(t => !ids.has(t.id));
    if (add.length && confirm(`${clean.length} işlem bulundu, ${add.length} tanesi yeni. Günlüğe eklensin mi?`)) { S.journal.push(...add); save(); }
    alert(`${add.length} işlem${nd ? ` ve ${nd} çizim` : ''} yüklendi.`); renderSettings(); if (nd) renderPanes();
  } catch { alert('Dosya okunamadı. Bu uygulamadan indirilen JSON dosyasını seçin.'); }
});

/* ---------- boot ---------- */
applyTheme();
renderSettings();
fillCalc();
renderPanes();
setTab(['chart','market','calc','journal','settings'].includes(S.ui.tab) ? S.ui.tab : 'chart');
// symbol edits in Settings remount the charts once the user goes back to them
$('#nav').addEventListener('click', () => { if (chartsDirty && S.ui.tab !== 'settings') { chartsDirty = false; remountAll(); } });

const net = () => $('#offline').hidden = navigator.onLine;
addEventListener('online', () => { net(); remountAll(); });
addEventListener('offline', net); net();

if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
}

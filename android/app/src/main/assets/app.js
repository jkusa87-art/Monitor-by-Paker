/* Monitor by Paker — interfejs (komputer: Electron, Android: WebView, strona: przeglądarka) */
(function () {
  const M = window.PakerMon;
  const desktop = !!(window.paker && window.paker.monRead), android = !!(window.PakerAndroid && window.PakerAndroid.monRead);
  const widgetMode = desktop && location.hash === '#widget';
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const store = {
    get(k, d) { try { const v = localStorage.getItem('paker-monitor-' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('paker-monitor-' + k, JSON.stringify(v)); } catch (e) { /* brak miejsca */ } },
  };

  /* ====================== język ====================== */
  const I = window.PakerI18n;
  const LANG = I.pick(store.get('lang', ''), navigator.languages && navigator.languages.length ? navigator.languages : navigator.language);
  const T = I.translator(LANG);
  const NAME = I.APP_NAMES[LANG] || I.APP_NAMES.en;
  document.documentElement.lang = LANG;
  document.title = NAME;
  if (android && window.PakerAndroid.setLang) window.PakerAndroid.setLang(LANG);
  /* nazwy czujników wytwarzane przez program są po polsku (klucze tłumaczeń); nazwy ze sprzętu zostają bez zmian */
  const tn = (s) => {
    let m = /^(?:Rdzeń |CPU Core #)(\d+)$/.exec(s); if (m) return T('Rdzeń {n}', { n: m[1] });
    if ((m = /^CPU Core #(\d+) Thread #(\d+)$/.exec(s))) return T('Rdzeń {n}', { n: m[1] }) + ' · ' + T('wątek {n}', { n: m[2] });
    if ((m = /^Temperature (?:#)?(\d+)$/.exec(s))) return T('Temperatura') + ' ' + m[1];
    return T(M.NAMES[s] || s);
  };
  const th = (s) => T(M.HWNAMES[s] || s);
  const H = window.PakerHw;

  /* ====================== ustawienia i stan ====================== */
  const cfg = Object.assign({ f: false, interval: 1000, adminOnStart: false, sound: false, sys: true, win: 300, pins: [], chart: [], rules: null, step: 0, scope: 'chart' }, store.get('cfg', {}));
  if (!Array.isArray(cfg.rules)) cfg.rules = M.DEFAULT_RULES.map((r) => Object.assign({}, r));
  if (![0, 5000, 30000, 60000].includes(cfg.step)) cfg.step = 0; // dawna wartość 1000 zostawiała puste pole „Co ile”
  const saveCfg = () => store.set('cfg', cfg);
  const fv = (s) => M.fmtValue(s.type, s.value, { f: cfg.f });
  const hist = new M.History(3600);
  const astate = M.newAlertState();
  let cur = [], info = { mode: 'none', status: 'idle' }, alog = store.get('alog', []);

  /* ====================== układ ====================== */
  const GROUPS = { temp: ['temp'], load: ['load', 'level', 'control'], fan: ['fan'], clock: ['clock', 'frequency'], power: ['power', 'voltage', 'current'] };
  const PAL = ['#3b9eff', '#f5b53d', '#34c98b', '#f0586b', '#b78cff', '#4fd1d9', '#ff8f5a', '#a3d977'];

  if (widgetMode) {
    document.documentElement.classList.add('widget');
    $('#app').innerHTML = `<div class="wdrag"><span>${esc(NAME)}</span><button class="btn sm" id="wClose" aria-label="${T('Zamknij widżet')}">✕</button></div><div id="wBody" aria-live="off"></div>`;
    $('#wClose').onclick = () => window.paker.monWidget('close');
  } else {
    $('#app').innerHTML = `
  <header>
    <img class="logo" src="icon.png" alt="">
    <div><h1>${esc(NAME)}</h1><small>${T(I.TAGLINE_KEY)}</small></div>
    <div class="sp"></div>
    <select id="lang" style="width:auto" aria-label="${T('Język')}">${Object.keys(I.NAMES).map((c) => `<option value="${c}"${c === LANG ? ' selected' : ''}>${I.NAMES[c]}</option>`).join('')}</select>
  </header>
  <div id="alertBar" class="alertbar" role="alert" hidden></div>
  <nav class="tabsbar" role="tablist">
    <button class="mtab on" id="tabSens" role="tab" aria-selected="true">${T('Czujniki')}</button>
    <button class="mtab" id="tabHw" role="tab" aria-selected="false">${T('Sprzęt')}</button>
    <button class="mtab" id="tabChart" role="tab" aria-selected="false">${T('Wykres')}</button>
    <button class="mtab" id="tabAlert" role="tab" aria-selected="false">${T('Alarmy')}</button>
    <button class="mtab" id="tabHist" role="tab" aria-selected="false">${T('Historia')}</button>
    <button class="mtab" id="tabBench" role="tab" aria-selected="false">${T('Test')}</button>
    <button class="mtab" id="howTo" type="button">${T('Jak to działa')}</button>
  </nav>

  <div class="page one" id="pgSens">
    <div id="tiles" class="tiles"></div>
    <section class="card"><div class="pad">
      <div class="row">
        <input type="text" id="sFilter" placeholder="${T('Szukaj czujnika…')}" aria-label="${T('Szukaj czujnika…')}" style="flex:1;min-width:140px">
        <select id="sType" style="width:auto" aria-label="${T('Wszystkie typy')}">
          <option value="">${T('Wszystkie typy')}</option><option value="temp">${T('Temperatury')}</option><option value="load">${T('Obciążenie')}</option>
          <option value="fan">${T('Wentylatory')}</option><option value="clock">${T('Zegary')}</option><option value="power">${T('Moc i napięcie')}</option></select>
      </div>
      <div class="drv" id="sDrv" hidden><div><b>${T('Temperatury, napięcia i moc procesora są wyłączone')}</b><span>${T('Windows podaje je tylko przez sterownik. Program użyje bezpłatnego, podpisanego sterownika PawnIO – instalację zobaczysz i zatwierdzisz w osobnym oknie.')}</span></div><button class="btn pri" id="sDrvBtn">${T('Włącz')}</button></div>
      <div id="sList"></div>
      <div class="note" id="sEmpty" hidden>${T('Brak czujników do pokazania. Ta platforma nie udostępnia odczytów – użyj programu na komputer lub Androida.')}</div>
    </div></section>
  </div>

  <div class="page one" id="pgHw" hidden>
    <section class="card"><div class="pad hw">
      <div class="hwtop"><nav id="hwNav" class="chips"></nav><span class="sp"></span><button class="btn sm" id="hwCopy">${T('Kopiuj')}</button><button class="btn sm" id="hwSave">${T('Zapisz raport')}</button></div>
      <div id="hwBody" class="hwbody"></div>
    </div></section>
  </div>

  <div class="page one" id="pgBench" hidden>
    <section class="card"><h2>${T('Test wydajności')}</h2><div class="pad">
      <div class="tiles"><div class="tile"><span class="gl">${T('Jeden rdzeń')}</span><b class="v" id="bOne">–</b><span class="u">${T('punkty')}</span></div>
        <div class="tile"><span class="gl">${T('Wszystkie rdzenie')}</span><b class="v" id="bAll">–</b><span class="u">${T('punkty')}</span></div>
        <div class="tile"><span class="gl">${T('Temperatura')}</span><b class="v" id="bTemp">–</b><span class="u" id="bTempU">&nbsp;</span></div></div>
      <div class="row"><button class="btn pri" id="bRun">${T('Uruchom test')}</button><button class="btn" id="bStress">${T('Obciąż procesor')}</button><span class="note" id="bState" role="status"></span></div>
      <div class="note" style="padding:8px 0">${T('Punkty porównuj tylko z wynikami tego programu. Obciążenie kończy się samo po 10 minutach albo gdy procesor osiągnie 95 °C.')}</div>
      <h3 class="sub">${T('Poprzednie wyniki')}</h3><div id="bHist"></div>
    </div></section>
  </div>

  <div class="page one" id="pgChart" hidden>
    <section class="card"><div class="pad">
      <div class="row"><label class="lbl" for="cWin">${T('Zakres czasu')}</label>
        <select id="cWin" style="width:auto"><option value="60">${T('1 min')}</option><option value="300">${T('5 min')}</option><option value="900">${T('15 min')}</option><option value="3600">${T('1 godz.')}</option></select></div>
      <canvas id="cv" height="300" role="img" aria-label="${T('Wykres')}"></canvas>
      <div id="cLegend" class="legend"></div>
      <div class="note" id="cNote"></div>
    </div></section>
  </div>

  <div class="page one" id="pgAlert" hidden>
    <section class="card"><h2>${T('Nowy alarm')}</h2><div class="pad">
      <div class="two"><div class="fld"><label for="aTarget">${T('Czujnik')}</label><select id="aTarget"></select></div>
        <div class="fld"><label for="aOp">${T('Gdy wartość')}</label><select id="aOp"><option value="gt">${T('jest większa lub równa')}</option><option value="lt">${T('jest mniejsza lub równa')}</option></select></div></div>
      <div class="two"><div class="fld"><label for="aVal">${T('Próg')} <span id="aUnit"></span></label><input type="number" id="aVal" value="85" step="any"></div>
        <div class="fld"><label for="aSecs">${T('Przez (s)')}</label><input type="number" id="aSecs" value="5" min="0" max="3600"></div></div>
      <div class="row"><button class="btn pri" id="aAdd">${T('Dodaj alarm')}</button></div>
    </div></section>
    <section class="card"><h2>${T('Alarmy')}</h2><div class="pad"><div id="aList"></div>
      <div class="row" style="padding-top:8px"><label class="chk"><input type="checkbox" id="aSound"> ${T('Dźwięk')}</label>
        <label class="chk"><input type="checkbox" id="aSys"> ${T('Powiadomienia systemowe')}</label></div></div></section>
    <section class="card"><h2>${T('Ostatnie alarmy')} <span class="sp"></span><button class="btn sm" id="aClear">${T('Wyczyść')}</button></h2><div class="pad"><div id="aLog"></div></div></section>
  </div>

  <div class="page one" id="pgHist" hidden>
    <section class="card"><h2>${T('Historia i eksport')}</h2><div class="pad">
      <div class="note" style="padding:0 0 8px">${T('Odczyty są zbierane w pamięci programu (do 3600 próbek) i znikają po jego zamknięciu.')}</div>
      <div class="two"><div class="fld"><label for="hScope">${T('Czujniki do eksportu')}</label><select id="hScope"><option value="chart">${T('Wybrane do wykresu')}</option><option value="all">${T('Wszystkie')}</option></select></div>
        <div class="fld"><label for="hWin">${T('Zakres czasu')}</label><select id="hWin"><option value="300">${T('5 min')}</option><option value="900">${T('15 min')}</option><option value="3600">${T('1 godz.')}</option></select></div></div>
      <div class="fld"><label for="hStep">${T('Co ile')}</label><select id="hStep"><option value="0">${T('Każda próbka')}</option><option value="5000">5 s</option><option value="30000">30 s</option><option value="60000">${T('1 min')}</option></select></div>
      <div class="row"><button class="btn pri" id="hCsv">${T('Eksport CSV')}</button><button class="btn danger" id="hClear">${T('Wyczyść historię')}</button></div>
      <div class="note" id="hSum" style="padding-top:8px"></div>
    </div></section>
  </div>

  <div class="page one" id="pgSet" hidden>
    <section class="card" id="setCard"><div class="pad">
      <div class="two"><div class="fld"><label for="uUnit">${T('Jednostka temperatury')}</label><select id="uUnit"><option value="c">°C</option><option value="f">°F</option></select></div>
        <div class="fld"><label for="uInt">${T('Odświeżanie')}</label><select id="uInt"><option value="1000">1 s</option><option value="2000">2 s</option><option value="5000">5 s</option></select></div></div>
      <div id="uDesk" hidden>
        <label class="chk"><input type="checkbox" id="uElev"> ${T('Odczytuj czujniki jako administrator (więcej czujników, zmiana po ponownym uruchomieniu)')}</label>
        <div class="row" style="padding-top:8px"><button class="btn" id="uWidget">${T('Pokaż widżet')}</button></div>
        <div class="note">${T('Widżet pokazuje czujniki zaznaczone przy „Do widżetu”.')}</div>
      </div>
      <div class="note" id="uSrc" style="padding-top:8px"></div>
      <div class="note warnbox" id="uWarn" hidden></div>
    </div></section>
  </div>
  <div class="foot">${T('Program nie wysyła niczego do internetu – odczyty zostają na urządzeniu.')} <a href="https://jkusa87-art.github.io/" target="_blank" rel="noopener">${T('Program z rodziny Paker')}</a></div>`;
  }

  let toastTimer = 0;
  function toast(msg) {
    let t = $('.toast'); if (!t) { t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.textContent = msg; t.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 2800);
  }

  /* ====================== zakładki ====================== */
  const TABS = { Sens: 'pgSens', Hw: 'pgHw', Chart: 'pgChart', Alert: 'pgAlert', Hist: 'pgHist', Bench: 'pgBench' };
  let tab = 'Sens';
  function showTab(k) {
    tab = k;
    for (const [n, pg] of Object.entries(TABS)) { $('#tab' + n).classList.toggle('on', n === k); $('#tab' + n).setAttribute('aria-selected', n === k); $('#' + pg).hidden = n !== k; }
    if (k === 'Hw') loadHw();
    if (k === 'Alert') { tsig = ''; renderAlerts(); }
    renderAll();
  }

  /* ====================== czujniki ====================== */
  const closed = new Set(store.get('closed', []) || []);
  let sig = '', rows = new Map();
  const typeOk = (s, g) => !g || GROUPS[g].indexOf(s.type) >= 0;
  function sensorList() {
    const q = ($('#sFilter').value || '').trim().toLowerCase(), g = $('#sType').value;
    return cur.filter((s) => typeOk(s, g) && (!q || (tn(s.name) + ' ' + th(s.hw)).toLowerCase().indexOf(q) >= 0));
  }
  function renderTiles() {
    const t = M.pickTiles(cur);
    $('#tiles').innerHTML = t.map((x) => `<div class="tile"><span class="gl">${esc(T(x.key))}</span><b class="v" data-tid="${esc(x.sensor.id)}">${esc(fv(x.sensor))}</b><span class="u">${esc(th(x.sensor.hw))}</span></div>`).join('');
  }
  function renderSensors() {
    const list = sensorList();
    $('#sEmpty').hidden = cur.length > 0;
    const sg = list.map((s) => s.id).join('|') + '#' + cfg.pins.join(',') + '#' + cfg.chart.join(',') + '#' + (cfg.f ? 1 : 0);
    const cols = $('#sList').clientWidth > 1000 ? 2 : 1;
    if (sg + cols !== sig) {
      sig = sg + cols; rows = new Map();
      const groups = new Map();
      for (const s of list) { if (!groups.has(s.hw)) groups.set(s.hw, []); groups.get(s.hw).push(s); }
      const q = ($('#sFilter').value || '').trim() || $('#sType').value;
      const box = Array.from({ length: cols }, () => ({ n: 0, h: '' })), span = desktop ? 6 : 5;
      for (const [hw, ss] of groups) {
        const parts = M.TGROUPS.map(([g, types]) => [g, ss.filter((x) => types.indexOf(x.type) >= 0)]).filter((x) => x[1].length);
        const h = `<details class="grp" data-hw="${esc(hw)}"${!closed.has(hw) || q ? ' open' : ''}><summary><b>${esc(th(hw))}</b> <small>${ss.length}</small></summary>
        <table class="stab"><thead><tr><th></th><th class="r">${T('teraz')}</th><th class="r">${T('min')}</th><th class="r">${T('maks.')}</th><th class="c">${T('Wykres')}</th>${desktop ? `<th class="c">${T('Widżet')}</th>` : ''}</tr></thead><tbody>${parts.map(([g, xs]) => `<tr class="gh"><td colspan="${span}">${T(g)}</td></tr>` + xs.map((s) => `<tr data-id="${esc(s.id)}">
          <td class="nm">${esc(tn(s.name))}</td><td class="r v"></td><td class="r mn"></td><td class="r mx"></td>
          <td class="c"><input type="checkbox" class="pc" data-act="chart" ${cfg.chart.indexOf(s.id) >= 0 ? 'checked' : ''} aria-label="${T('Na wykres')}: ${esc(tn(s.name))}" title="${T('Na wykres')}"></td>
          ${desktop ? `<td class="c"><input type="checkbox" class="pc" data-act="pin" ${cfg.pins.indexOf(s.id) >= 0 ? 'checked' : ''} aria-label="${T('Do widżetu')}: ${esc(tn(s.name))}" title="${T('Do widżetu')}"></td>` : ''}</tr>`).join('')).join('')}</tbody></table></details>`;
        const b = box.reduce((a, x) => (x.n < a.n ? x : a)); b.h += h; b.n += ss.length + parts.length + 3;
      }
      $('#sList').innerHTML = box.map((b) => `<div>${b.h}</div>`).join(''); $('#sList').className = 'tree c' + cols;
      $$('#sList details').forEach((d) => { d.ontoggle = () => { if (d.open) closed.delete(d.dataset.hw); else closed.add(d.dataset.hw); store.set('closed', Array.from(closed)); }; });
      $$('#sList tbody tr[data-id]').forEach((tr) => { rows.set(tr.dataset.id, tr); });
      $$('#sList .pc').forEach((cb) => { cb.onchange = () => { const id = cb.closest('tr').dataset.id, arr = cb.dataset.act === 'pin' ? cfg.pins : cfg.chart; const i = arr.indexOf(id); if (cb.checked && i < 0) arr.push(id); if (!cb.checked && i >= 0) arr.splice(i, 1); if (cfg.chart.length > 8) cfg.chart.length = 8; saveCfg(); }; });
    }
    for (const s of list) {
      const tr = rows.get(s.id); if (!tr) continue;
      tr.querySelector('.v').textContent = fv(s);
      const st = hist.stats(s.id);
      if (st) { tr.querySelector('.mn').textContent = M.fmtValue(s.type, st.min, { f: cfg.f }); tr.querySelector('.mx').textContent = M.fmtValue(s.type, st.max, { f: cfg.f }); }
    }
    $('#sDrv').hidden = !(desktop && !/ Electron\/22\./.test(navigator.userAgent) && info.mode === 'helper' && !info.driver);
    renderTiles();
  }
  ['#sFilter', '#sType'].forEach((s) => { const el = $(s); if (el) el.oninput = el.onchange = () => { sig = ''; renderSensors(); }; });

  /* ====================== sprzęt ====================== */
  let hwData = null, hwSec = store.get('hwsec', 'cpu'), hwSig = '', hwBusy = false;
  const fdate = (x, time) => { if (!x) return ''; const d = new Date(x); if (isNaN(d)) return ''; const l = LANG === 'zh' ? 'zh-CN' : LANG; return time ? d.toLocaleString(l, { dateStyle: 'medium', timeStyle: 'short' }) : d.toLocaleDateString(l, { dateStyle: 'medium' }); };
  function webGpu() {
    try { const g = document.createElement('canvas').getContext('webgl'), x = g && g.getExtension('WEBGL_debug_renderer_info'); return g ? [{ name: String(g.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : g.RENDERER)), maker: String(g.getParameter(x ? x.UNMASKED_VENDOR_WEBGL : g.VENDOR)) }] : []; } catch (e) { return []; }
  }
  async function loadHw() {
    if (hwData && !hwData.partial || hwBusy || widgetMode) return;
    hwBusy = true;
    try {
      const scr = [{ name: '', res: Math.round(screen.width * devicePixelRatio) + ' × ' + Math.round(screen.height * devicePixelRatio) }];
      if (desktop && window.paker.monHw) {
        const r = await window.paker.monHw();
        if (r && r.kind === 'windows') hwData = H.fromWindows(r);
        else if (r && r.kind === 'ready') { hwData = r.data; hwData.gpu = webGpu(); hwData.mon = scr; }
        else if (r) { hwData = H.fromWindows(r); hwData.cpu.threads = r.threads; hwData.gpu = webGpu(); hwData.mon = scr; hwData.partial = !!r.wait; }
      } else if (android && window.PakerAndroid.monInfo) { hwData = H.fromAndroid(JSON.parse(window.PakerAndroid.monInfo())); hwData.gpu = webGpu(); }
      else { const nav = navigator; hwData = { cpu: { threads: nav.hardwareConcurrency, cache: {} }, board: { slots: [] }, gpu: webGpu(), mon: scr, disks: [], net: [], chips: [], os: { name: (nav.userAgentData && nav.userAgentData.platform) || nav.platform }, ram: (nav.deviceMemory || 0) * 1073741824 }; }
    } catch (e) { /* spróbujemy przy następnym odczycie */ }
    hwBusy = false; hwSig = ''; if (tab === 'Hw') renderHw();
  }
  function liveCpu() {
    const by = (hw, t) => cur.filter((x) => x.hwType === hw && x.type === t), pick = (l, re) => l.find((x) => re.test(x.name)), t = {};
    M.pickTiles(cur).forEach((x) => { t[x.key] = x.sensor; });
    const v = pick(by('cpu', 'voltage'), /core|vid/i) || by('cpu', 'voltage')[0];
    return { clock: t.Zegar && t.Zegar.value, load: t['Obciążenie CPU'] && fv(t['Obciążenie CPU']), temp: t.CPU && fv(t.CPU), power: t['Moc procesora'] && fv(t['Moc procesora']), volt: v && fv(v), mem: t['Pamięć'] && fv(t['Pamięć']) };
  }
  const hwSections = () => H.sections(hwData, liveCpu(), { T, date: fdate });
  let hwMod = 0;
  function renderHw() {
    if (!hwData || hwData.partial) loadHw();
    if (!hwData) { $('#hwBody').innerHTML = `<div class="empty">${T('Odczytuję dane o sprzęcie…')}</div>`; return; }
    const secs = hwSections(), sec = secs.find((x) => x.id === hwSec) || secs[0]; if (!sec) return;
    const mods = sec.cards.map((c, i) => (c.title === 'Moduł {n}' ? i : -1)).filter((i) => i >= 0); if (hwMod >= mods.length) hwMod = 0;
    const g = LANG + sec.id + hwMod + JSON.stringify(sec.cards.map((c) => [c.title, c.rows.map((r) => r[0])]));
    if (g !== hwSig) {
      hwSig = g;
      $('#hwNav').innerHTML = secs.map((x) => `<button class="chip${x === sec ? ' on' : ''}" data-s="${x.id}">${esc(T(x.title))}</button>`).join('');
      $$('#hwNav .chip').forEach((b) => { b.onclick = () => { hwSec = b.dataset.s; store.set('hwsec', hwSec); renderHw(); }; });
      /* kości pamięci w jednej ramce, przełączane przyciskami obok siebie */
      const head = (c, i) => (mods.length > 1 && i === mods[hwMod] ? `<h3 class="mods">${mods.map((m, k) => `<button class="chip${k === hwMod ? ' on' : ''}" data-m="${k}">${esc(T(sec.cards[m].title, sec.cards[m].vars))}</button>`).join('')}</h3>` : `<h3>${esc(T(c.title, c.vars))}</h3>`);
      $('#hwBody').innerHTML = sec.cards.map((c, i) => (mods.length > 1 && mods.includes(i) && i !== mods[hwMod] ? '' : `<div class="spec">${head(c, i)}<dl>${c.rows.map((r, k) => `<dt>${esc(r[2] === 'raw' ? r[0] : T(r[0]))}</dt><dd data-c="${i}.${k}"></dd>`).join('')}</dl></div>`)).join('');
      $$('#hwBody .mods .chip').forEach((b) => { b.onclick = () => { hwMod = +b.dataset.m; renderHw(); }; });
      $$('#hwBody dd').forEach((d) => { const [i, k] = d.dataset.c.split('.'), r = sec.cards[i].rows[k]; if (r[2] !== 'secret') return; const b = document.createElement('button'); b.className = 'btn sm'; b.textContent = T('Pokaż'); b.onclick = () => { d.dataset.shown = '1'; d.textContent = r[1]; }; d.appendChild(b); d.dataset.secret = '1'; });
    }
    $$('#hwBody dd').forEach((d) => { if (d.dataset.secret) return; const [i, k] = d.dataset.c.split('.'), v = String(sec.cards[i].rows[k][1]); if (d.textContent !== v) d.textContent = v; });
  }
  async function saveText(text, name, mime) {
    const bytes = new TextEncoder().encode('\ufeff' + text); let ok = true;
    if (desktop) ok = !!(await window.paker.saveAs(name, b64(bytes)));
    else if (android) ok = window.PakerAndroid.saveFile(b64(bytes), name, mime);
    else { const a = document.createElement('a'), url = URL.createObjectURL(new Blob([bytes], { type: mime })); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 5000); }
    if (ok) toast(T('Zapisano'));
  }
  if (!widgetMode) {
    const rep = () => H.report(hwSections(), NAME, T);
    $('#hwSave').onclick = () => { if (hwData) saveText(rep(), 'monitor-' + new Date().toISOString().slice(0, 10) + '.txt', 'text/plain'); };
    $('#hwCopy').onclick = async () => { if (!hwData) return; try { if (android) window.PakerAndroid.copyText(rep()); else await navigator.clipboard.writeText(rep()); toast(T('Skopiowano')); } catch (e) { const a = document.createElement('textarea'); a.value = rep(); document.body.appendChild(a); a.select(); document.execCommand('copy'); a.remove(); toast(T('Skopiowano')); } };
    $('#sDrvBtn').onclick = async () => {
      const b = $('#sDrvBtn'); if (b.dataset.done) { window.paker.monRestart(); return; }
      b.disabled = true; const r = await window.paker.monDriver(); b.disabled = false;
      if (r === 'done') { b.dataset.done = '1'; b.textContent = T('Uruchom program ponownie'); }
    };
  }

  /* ====================== test wydajności ====================== */
  let workers = [], stress = 0, stressT = 0;
  const cores = () => Math.min(navigator.hardwareConcurrency || 4, 128);
  const cpuTemp = () => { const x = M.pickTiles(cur).find((t) => t.key === 'CPU'); return x ? x.sensor : null; };
  function stopWorkers() { workers.forEach((w) => w.terminate()); workers = []; }
  function runWorkers(n, ms) {
    stopWorkers();
    return Promise.all(Array.from({ length: n }, () => new Promise((res, rej) => { const w = new Worker('bench.js'); workers.push(w); w.onmessage = (e) => res(e.data.rate); w.onerror = rej; w.postMessage({ ms }); }))).then((r) => { stopWorkers(); return r.reduce((a, b) => a + b, 0); });
  }
  function renderBench() {
    const t = cpuTemp(); $('#bTemp').textContent = t ? fv(t) : '–'; $('#bTempU').textContent = t ? tn(t.name) : ' ';
    const h = store.get('bench', []);
    $('#bHist').innerHTML = h.length ? `<table class="stab"><thead><tr><th></th><th class="r">${T('Jeden rdzeń')}</th><th class="r">${T('Wszystkie rdzenie')}</th></tr></thead><tbody>${h.slice().reverse().map((x) => `<tr><td class="nm">${esc(fdate(x.t, true))}</td><td class="r">${+x.one}</td><td class="r">${+x.all}</td></tr>`).join('')}</tbody></table>` : `<div class="empty" style="padding:12px">${T('Brak wyników.')}</div>`;
  }
  function endStress(msg) { if (!stress) return; stress = 0; stopWorkers(); $('#bStress').textContent = T('Obciąż procesor'); $('#bRun').disabled = false; $('#bState').textContent = msg || ''; }
  function stressTick() {
    if (!stress) return;
    const s = Math.floor((Date.now() - stressT) / 1000), t = cpuTemp();
    if (t && t.value >= 95) endStress(T('Zatrzymano: procesor osiągnął {t}.', { t: fv(t) }));
    else if (s >= 600) endStress(T('Zakończono po 10 minutach.'));
    else $('#bState').textContent = T('Obciążenie trwa') + ' ' + Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  }
  if (!widgetMode) {
    $('#bRun').onclick = async () => {
      $('#bRun').disabled = $('#bStress').disabled = true; $('#bOne').textContent = $('#bAll').textContent = '–';
      try {
        $('#bState').textContent = T('Mierzę jeden rdzeń…'); const one = Math.round(await runWorkers(1, 4000)); $('#bOne').textContent = one;
        $('#bState').textContent = T('Mierzę wszystkie rdzenie…'); const all = Math.round(await runWorkers(cores(), 5000)); $('#bAll').textContent = all;
        const h = store.get('bench', []); h.push({ t: Date.now(), one, all }); store.set('bench', h.slice(-10)); $('#bState').textContent = '';
      } catch (e) { stopWorkers(); $('#bState').textContent = T('Błąd'); }
      $('#bRun').disabled = $('#bStress').disabled = false; renderBench();
    };
    $('#bStress').onclick = () => {
      if (stress) { endStress(); return; }
      stress = 1; stressT = Date.now(); $('#bRun').disabled = true; $('#bStress').textContent = T('Zatrzymaj'); runWorkers(cores(), 600000).catch(() => {}); stressTick();
    };
  }

  /* ====================== wykres ====================== */
  const cvs = widgetMode ? null : $('#cv');
  function drawChart() {
    const ctx = cvs.getContext('2d'), dpr = window.devicePixelRatio || 1, W = cvs.clientWidth || 600, H = 300;
    cvs.width = W * dpr; cvs.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const css = getComputedStyle(document.documentElement), line = css.getPropertyValue('--line').trim() || '#263147', mut = css.getPropertyValue('--mut').trim() || '#b3bfd3';
    const ids = cfg.chart.filter((id) => hist.data.has(id)), win = cfg.win * 1000, now = Date.now(), t0 = now - win;
    const L = 46, R = 10, Tp = 10, B = 22, pw = W - L - R, ph = H - Tp - B;
    ctx.font = '11px system-ui,sans-serif'; ctx.fillStyle = mut; ctx.strokeStyle = line; ctx.lineWidth = 1;
    const metas = ids.map((id) => hist.meta.get(id)), same = metas.every((m) => m.type === metas[0].type);
    const sers = ids.map((id) => hist.series(id, t0));
    let lo = Infinity, hi = -Infinity;
    const val = (m, v) => M.plain(m.type, v, cfg.f);
    sers.forEach((s, k) => s.v.forEach((v) => { if (isFinite(v)) { const x = val(metas[k], v); if (x < lo) lo = x; if (x > hi) hi = x; } }));
    if (!isFinite(lo)) { lo = 0; hi = 1; }
    if (same && (metas[0].type === 'load' || metas[0].type === 'level' || metas[0].type === 'control')) { lo = 0; hi = 100; }
    else { const pad = Math.max((hi - lo) * 0.1, 1); lo -= pad; hi += pad; if (lo < 0 && sers.every((s, k) => s.v.every((v) => !isFinite(v) || v >= 0))) lo = 0; }
    for (let i = 0; i <= 4; i++) {
      const y = Tp + ph * i / 4; ctx.beginPath(); ctx.moveTo(L, y); ctx.lineTo(W - R, y); ctx.stroke();
      if (same) ctx.fillText((hi - (hi - lo) * i / 4).toFixed(Math.abs(hi - lo) < 10 ? 1 : 0), 4, y + 4);
    }
    const ticks = cfg.win >= 3600 ? [0, 15, 30, 45, 60] : cfg.win >= 900 ? [0, 5, 10, 15] : cfg.win >= 300 ? [0, 1, 2, 3, 4, 5] : [0, 15, 30, 45, 60];
    ticks.forEach((m) => { const sec = cfg.win >= 300 ? m * 60 : m, x = L + pw - pw * sec / cfg.win; if (sec > cfg.win) return; ctx.fillText(m === 0 ? '0' : '-' + m + (cfg.win >= 300 ? ' min' : ' s'), Math.max(L, x - 14), H - 6); });
    sers.forEach((s, k) => {
      ctx.strokeStyle = PAL[k % PAL.length]; ctx.lineWidth = 2; ctx.beginPath(); let pen = false;
      let a = lo, b = hi;
      if (!same) { let mn = Infinity, mx = -Infinity; s.v.forEach((v) => { if (isFinite(v)) { const x = val(metas[k], v); if (x < mn) mn = x; if (x > mx) mx = x; } }); const p = Math.max((mx - mn) * 0.1, 1); a = mn - p; b = mx + p; }
      s.t.forEach((t, i) => {
        const v = s.v[i]; if (!isFinite(v)) { pen = false; return; }
        const x = L + pw * (t - t0) / win, y = Tp + ph * (1 - (val(metas[k], v) - a) / (b - a || 1));
        if (!pen) { ctx.moveTo(x, y); pen = true; } else ctx.lineTo(x, y);
      });
      ctx.stroke();
    });
    $('#cLegend').innerHTML = ids.map((id, k) => { const m = hist.meta.get(id), s = cur.find((x) => x.id === id);
      return `<span class="lg"><i style="background:${PAL[k % PAL.length]}"></i>${esc(th(m.hw))} · ${esc(tn(m.name))}: <b>${s ? esc(fv(s)) : '–'}</b> <button class="btn sm" data-rm="${esc(id)}" aria-label="${T('Usuń')}">✕</button></span>`; }).join('');
    $$('#cLegend [data-rm]').forEach((b) => { b.onclick = () => { cfg.chart = cfg.chart.filter((x) => x !== b.dataset.rm); saveCfg(); sig = ''; drawChart(); }; });
    $('#cNote').textContent = !ids.length ? T('Zaznacz czujniki na liście, aby zobaczyć je na wykresie.') : same ? '' : T('Różne jednostki – każdy przebieg ma własną skalę.');
  }
  if ($('#cWin')) { $('#cWin').value = String(cfg.win); $('#cWin').onchange = () => { cfg.win = +$('#cWin').value; saveCfg(); drawChart(); }; }

  /* ====================== alarmy ====================== */
  const ruleUnit = (r) => { const t = r.target === 'temp' ? 'temp' : (hist.meta.get(String(r.target).slice(3)) || {}).type; return t ? ' ' + M.unit(t) : ''; };
  const ruleText = (r) => { const target = r.target === 'temp' ? T('Dowolna temperatura') : (() => { const m = hist.meta.get(r.target.slice(3)); return m ? th(m.hw) + ' · ' + tn(m.name) : r.target.slice(3); })();
    return T(r.op === 'lt' ? '{t} ≤ {v}, przez {s} s' : '{t} ≥ {v}, przez {s} s', { t: target, v: r.value + ruleUnit(r), s: r.secs }); };
  let tsig = '';
  const unitHint = () => { const v = $('#aTarget').value, t = v === 'temp' ? 'temp' : (cur.find((x) => 'id:' + x.id === v) || {}).type; $('#aUnit').textContent = t && M.unit(t) ? '(' + M.unit(t) + ')' : ''; };
  function fillTargets() {
    const sel = $('#aTarget'); if (!sel) return;
    const g = cur.map((x) => x.id).join('|'); if (g === tsig) return; tsig = g;
    const old = sel.value;
    sel.innerHTML = `<option value="temp">${T('Dowolna temperatura')}</option>` + cur.map((x) => `<option value="id:${esc(x.id)}">${esc(th(x.hw))} · ${esc(tn(x.name))}</option>`).join('');
    if (old) sel.value = old;
    unitHint();
  }
  function renderAlerts() {
    $('#aList').innerHTML = cfg.rules.length ? cfg.rules.map((r, i) => `<div class="rule"><label class="chk"><input type="checkbox" data-i="${i}" ${r.on ? 'checked' : ''}> ${esc(ruleText(r))}</label><button class="btn sm danger" data-del="${i}" aria-label="${T('Usuń')}">${T('Usuń')}</button></div>`).join('') : `<div class="empty">${T('Brak alarmów.')}</div>`;
    $$('#aList input[data-i]').forEach((cb) => { cb.onchange = () => { cfg.rules[+cb.dataset.i].on = cb.checked; saveCfg(); }; });
    $$('#aList [data-del]').forEach((b) => { b.onclick = () => { cfg.rules.splice(+b.dataset.del, 1); saveCfg(); renderAlerts(); }; });
    $('#aLog').innerHTML = alog.length ? alog.slice().reverse().map((e) => `<div class="logrow ${e.kind}"><small>${esc(new Date(e.t).toLocaleTimeString(LANG === 'zh' ? 'zh-CN' : LANG))}</small> ${esc(e.text)}</div>`).join('') : `<div class="empty">${T('Brak alarmów w tej sesji.')}</div>`;
  }
  function beep() {
    try { const A = new (window.AudioContext || window.webkitAudioContext)(), o = A.createOscillator(), g = A.createGain(); o.frequency.value = 880; g.gain.value = 0.15; o.connect(g); g.connect(A.destination); o.start(); o.stop(A.currentTime + 0.25); setTimeout(() => A.close(), 600); } catch (e) { /* bez dźwięku */ }
  }
  function notifySys(text) {
    if (!cfg.sys) return;
    if (desktop && window.paker.monNotify) window.paker.monNotify(NAME, text);
    else if (android && window.PakerAndroid.monNotify) window.PakerAndroid.monNotify(text);
    else if (typeof Notification !== 'undefined' && Notification.permission === 'granted') { try { new Notification(NAME, { body: text }); } catch (e) { /* brak */ } }
  }
  function onEvents(evs) {
    for (const ev of evs) {
      const nm = th(ev.sensor.hw) + ' · ' + tn(ev.sensor.name), v = M.fmtValue(ev.sensor.type, ev.value, { f: cfg.f });
      const text = ev.kind === 'on' ? T('Alarm: {s} – {v}', { s: nm, v }) : T('Wartość wróciła do normy: {s} – {v}', { s: nm, v });
      alog.push({ t: ev.t, kind: ev.kind, text }); if (alog.length > 40) alog.shift();
      const bar = $('#alertBar');
      if (ev.kind === 'on') { bar.textContent = text; bar.hidden = false; if (cfg.sound) beep(); notifySys(text); } else if (bar.textContent && !Object.keys(astate.active).length) bar.hidden = true;
    }
    if (evs.length) { store.set('alog', alog); if (tab === 'Alert') renderAlerts(); }
  }
  if (!widgetMode) {
    $('#alertBar').onclick = () => { $('#alertBar').hidden = true; };
    $('#alertBar').title = T('Zamknij');
    $('#aAdd').onclick = () => {
      const val = parseFloat($('#aVal').value), secs = Math.max(0, Math.min(3600, parseInt($('#aSecs').value, 10) || 0));
      if (!isFinite(val)) return;
      cfg.rules.push({ id: 'r' + Date.now().toString(36), name: '', target: $('#aTarget').value, op: $('#aOp').value, value: val, secs, on: true });
      saveCfg(); renderAlerts();
    };
    $('#aTarget').onchange = unitHint;
    $('#aClear').onclick = () => { alog = []; store.set('alog', alog); renderAlerts(); };
    $('#aSound').checked = !!cfg.sound; $('#aSys').checked = !!cfg.sys;
    $('#aSound').onchange = () => { cfg.sound = $('#aSound').checked; saveCfg(); if (cfg.sound) beep(); };
    $('#aSys').onchange = () => { cfg.sys = $('#aSys').checked; saveCfg(); if (cfg.sys && !desktop && !android && typeof Notification !== 'undefined' && Notification.permission === 'default') Notification.requestPermission(); };
  }

  /* ====================== historia, eksport ====================== */
  const b64 = (bytes) => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(s); };
  function renderHist() {
    $('#hSum').textContent = T('Zebrane próbki: {n}, czujników: {c}', { n: hist.n, c: hist.data.size });
  }
  if (!widgetMode) {
    $('#hWin').value = '3600'; $('#hStep').value = String(cfg.step); $('#hScope').value = cfg.scope;
    $('#hScope').onchange = $('#hStep').onchange = () => { cfg.scope = $('#hScope').value; cfg.step = +$('#hStep').value; saveCfg(); };
    $('#hClear').onclick = () => { if (confirm(T('Wyczyścić historię odczytów?'))) { hist.clear(); sig = ''; renderAll(); } };
    $('#hCsv').onclick = async () => {
      const ids = $('#hScope').value === 'all' ? Array.from(hist.data.keys()) : cfg.chart.filter((id) => hist.data.has(id));
      if (!ids.length || !hist.n) { toast(T('Brak danych do eksportu.')); return; }
      const text = M.csv(hist, ids, Date.now() - (+$('#hWin').value) * 1000, +$('#hStep').value, cfg.f);
      await saveText(text, 'monitor-' + new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-') + '.csv', 'text/csv');
    };
  }

  /* ====================== ustawienia ====================== */
  const MODE = { helper: 'LibreHardwareMonitor', linux: 'Linux (/sys, /proc)', basic: null };
  function renderSettings() {
    const warn = [];
    let src;
    if (android) src = 'Android';
    else if (info.mode === 'helper') src = 'LibreHardwareMonitor' + (info.admin ? '' : ' – ' + T('tryb ograniczony'));
    else if (info.mode === 'linux') src = MODE.linux;
    else if (desktop) src = T('tryb podstawowy (procesor i pamięć)');
    else src = T('przeglądarka');
    $('#uSrc').textContent = T('Źródło odczytów: {m}', { m: src });
    if (desktop && info.status === 'starting') warn.push(T('Uruchamianie odczytu czujników…'));
    if (desktop && info.status === 'denied') warn.push(T('Odmówiono uprawnień administratora – działa tryb ograniczony (mniej czujników).'));
    if (desktop && info.status === 'nohelper') warn.push(T('Nie znaleziono pomocnika czujników – działa tryb podstawowy.'));
    if (desktop && info.status === 'timeout') warn.push(T('Pomocnik czujników nie odpowiedział – działa tryb podstawowy.'));
    if (android) warn.push(T('Android udostępnia aplikacjom tylko część czujników: baterię, pamięć, miejsce na dysku i – jeśli system pozwala – strefy termiczne.'));
    if (desktop && info.mode === 'linux' && !cur.some((s) => s.type === 'temp')) warn.push(T('Brak temperatur: sprawdź, czy załadowane są moduły jądra czujników (np. coretemp, k10temp).'));
    $('#uWarn').hidden = !warn.length; $('#uWarn').innerHTML = warn.map(esc).join('<br>');
  }
  if (!widgetMode) {
    $('#uUnit').value = cfg.f ? 'f' : 'c'; $('#uInt').value = String(cfg.interval);
    $('#uUnit').onchange = () => { cfg.f = $('#uUnit').value === 'f'; saveCfg(); sig = ''; renderAll(); };
    $('#uInt').onchange = () => { cfg.interval = +$('#uInt').value; saveCfg(); };
    /* ustawienia programu są zakładką w oknie ikony ustawień */
    window.PakerProgramSettings = { mount(root) { const c = $('#setCard'); root.appendChild(c); renderSettings(); return () => { $('#pgSet').appendChild(c); }; } };
    if (desktop) {
      $('#uDesk').hidden = false; $('#uElev').checked = M.adminOnStart(cfg);
      $('#uElev').onchange = () => { cfg.adminOnStart = $('#uElev').checked; saveCfg(); };
      const wb = $('#uWidget');
      const wl = async () => { const o = await window.paker.monWidget('state'); wb.textContent = T(o ? 'Ukryj widżet' : 'Pokaż widżet'); wb.dataset.open = o ? '1' : ''; };
      wb.onclick = async () => { await window.paker.monWidget(wb.dataset.open ? 'close' : 'open'); setTimeout(wl, 300); };
      wl();
    }
    $('#lang').onchange = () => { store.set('lang', $('#lang').value); location.reload(); };
  }

  /* ====================== widżet ====================== */
  function renderWidget() {
    const pins = store.get('cfg', {}).pins || [];
    let list = pins.map((id) => cur.find((s) => s.id === id)).filter(Boolean);
    if (!list.length) list = M.pickTiles(cur).map((x) => Object.assign({}, x.sensor, { name: x.key }));
    const f = !!(store.get('cfg', {}).f);
    $('#wBody').innerHTML = list.map((s) => `<div class="wrow"><span class="wn">${esc(tn(s.name))}</span><b>${esc(M.fmtValue(s.type, s.value, { f }))}</b></div>`).join('') || `<div class="empty">–</div>`;
  }

  /* ====================== pętla odczytu ====================== */
  function renderAll() {
    if (widgetMode) { renderWidget(); return; }
    if (tab === 'Sens') renderSensors();
    else if (tab === 'Chart') drawChart();
    else if (tab === 'Alert') fillTargets();
    else if (tab === 'Hist') renderHist();
    else if (tab === 'Hw') renderHw();
    else if (tab === 'Bench') renderBench();
    renderSettings();
  }
  async function readOnce() {
    let snap = null;
    if (desktop) snap = await window.paker.monRead();
    else if (android) { try { snap = { mode: 'android', status: 'running', sensors: M.normalizeRows(JSON.parse(window.PakerAndroid.monRead())) }; } catch (e) { snap = { mode: 'android', status: 'error', sensors: [] }; } }
    else if (navigator.getBattery) { try { const b = await navigator.getBattery(); snap = { mode: 'web', status: 'running', sensors: [{ id: 'web/bat', hw: 'Bateria', hwType: 'battery', type: 'level', name: 'Poziom naładowania', value: b.level * 100 }] }; } catch (e) { /* brak */ } }
    if (!snap) snap = { mode: 'web', status: 'running', sensors: [] };
    info = snap; cur = snap.sensors || [];
  }
  let timer = 0, running = false;
  async function tick() {
    if (!running) return;
    try {
      await readOnce();
      if (!widgetMode) {
        const now = Date.now();
        hist.push(now, cur);
        stressTick();
        onEvents(M.evalRules(cfg.rules, cur, astate, now));
        if (!cfg.chart.length && cur.length && !cfg.seeded) { cfg.chart = M.pickTiles(cur).slice(0, 3).map((x) => x.sensor.id); cfg.seeded = true; saveCfg(); sig = ''; }
      }
      if (!document.hidden || widgetMode) renderAll();
    } catch (e) { /* kolejny odczyt za chwilę */ }
    timer = setTimeout(tick, widgetMode ? 1000 : cfg.interval);
  }
  function startLoop() { if (running) return; running = true; tick(); }
  function stopLoop() { if (!widgetMode) endStress(); running = false; clearTimeout(timer); }
  window.pakerPause = () => { if (android) stopLoop(); };
  window.pakerBack = () => { const g = $('.guide .ghead .btn'); if (!g) return false; g.click(); return true; };
  document.addEventListener('visibilitychange', () => { if (android) { if (document.hidden) stopLoop(); else startLoop(); } else if (!document.hidden) renderAll(); });
  window.addEventListener('storage', () => { if (widgetMode) renderWidget(); });
  window.addEventListener('resize', () => { if (tab === 'Chart') drawChart(); });

  if (!widgetMode) for (const k of Object.keys(TABS)) $('#tab' + k).onclick = () => showTab(k);
  (async () => {
    if (desktop && !widgetMode) { try { info = await window.paker.monStart({ elevate: M.adminOnStart(cfg) }); } catch (e) { /* tryb podstawowy */ } }
    startLoop();
  })();

  /* ====================== instrukcja „Jak to działa” (wspólna: pakersoft.com/pomoc) ====================== */
  if (!widgetMode) $('#howTo').onclick = () => {
    const title = T('Jak to działa');
    if (!navigator.onLine) { toast(T('Do obejrzenia instrukcji potrzebny jest internet.')); return; }
    const g = { Hw: 1, Chart: 2, Alert: 3, Hist: 2, Bench: 4 }[tab] || 0;
    const d = document.createElement('div'); d.className = 'guide'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-label', title);
    d.innerHTML = `<div class="gbox"><div class="ghead"><h2>${title}</h2><button class="btn sm" aria-label="${T('Zamknij')}">✕</button></div><iframe title="${title}" src="https://pakersoft.com/pomoc/?app=monitor&amp;embed=1&amp;g=${g}&amp;lang=${LANG}&amp;theme=${document.documentElement.dataset.theme === 'light' ? 'light' : 'dark'}"></iframe></div>`;
    const key = (e) => { if (e.key === 'Escape') close(); }, close = () => { d.remove(); document.removeEventListener('keydown', key); $('#howTo').focus(); };
    document.addEventListener('keydown', key); d.onclick = (e) => { if (e.target === d || e.target.closest('.ghead .btn')) close(); };
    document.body.appendChild(d); $('.ghead .btn', d).focus();
  };
})();

/* Monitor by Paker — rdzeń: model czujników, historia, alarmy, CSV, odczyt Linuksa (/sys, /proc) */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PakerMon = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const UNITS = { temp: '°C', load: '%', control: '%', level: '%', humidity: '%', clock: 'MHz', frequency: 'Hz', fan: 'RPM', voltage: 'V', current: 'A', power: 'W',
    data: 'GB', smalldata: 'MB', throughput: 'B/s', flow: 'L/h', timespan: 's', energy: 'mWh', noise: 'dBA', timing: 'ns',  factor: '', conductivity: 'µS/cm' };
  const TYPES = Object.keys(UNITS);
  const HW = ['cpu', 'gpu', 'memory', 'storage', 'battery', 'board', 'network', 'other'];
  const MAX_SENSORS = 600;

  const num = (v) => typeof v === 'number' && isFinite(v);
  const cToF = (c) => c * 9 / 5 + 32;
  // Old saved elevate=true could be a default, not an explicit user choice.
  const adminOnStart = (cfg) => !!cfg && cfg.adminOnStart === true;
  const str = (s, n) => String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, n || 120);

  function hwKind(t) {
    t = String(t || '').toLowerCase();
    if (t.startsWith('gpu')) return 'gpu';
    if (t === 'cpu') return 'cpu';
    if (t === 'memory') return 'memory';
    if (t === 'storage') return 'storage';
    if (t === 'battery') return 'battery';
    if (t === 'motherboard' || t === 'superio' || t === 'embeddedcontroller' || t === 'board') return 'board';
    if (t === 'network') return 'network';
    return 'other';
  }

  /* ---------- wartości i jednostki ---------- */
  function unit(type, opts) { return type === 'temp' && opts && opts.f ? '°F' : (UNITS[type] || ''); }
  function fmtValue(type, v, opts) {
    if (!num(v)) return '–';
    const f = opts && opts.f;
    switch (type) {
      case 'temp': return (f ? cToF(v) : v).toFixed(1) + (f ? ' °F' : ' °C');
      case 'load': case 'control': case 'level': case 'humidity': return v.toFixed(1) + ' %';
      case 'clock': return v >= 1000 ? (v / 1000).toFixed(2) + ' GHz' : v.toFixed(0) + ' MHz';
      case 'frequency': return v >= 1e6 ? (v / 1e6).toFixed(2) + ' MHz' : v >= 1e3 ? (v / 1e3).toFixed(1) + ' kHz' : v.toFixed(0) + ' Hz';
      case 'fan': return v.toFixed(0) + ' RPM';
      case 'voltage': return v.toFixed(3) + ' V';
      case 'current': return v.toFixed(2) + ' A';
      case 'power': return v.toFixed(1) + ' W';
      case 'data': return v.toFixed(1) + ' GB';
      case 'smalldata': return v >= 1024 ? (v / 1024).toFixed(2) + ' GB' : v.toFixed(0) + ' MB';
      case 'throughput': return v >= 1e6 ? (v / 1e6).toFixed(2) + ' MB/s' : v >= 1e3 ? (v / 1e3).toFixed(1) + ' KB/s' : v.toFixed(0) + ' B/s';
      case 'timespan': return v >= 3600 ? (v / 3600).toFixed(1) + ' h' : v >= 60 ? (v / 60).toFixed(1) + ' min' : v.toFixed(0) + ' s';
      case 'energy': return v.toFixed(0) + ' mWh';
      case 'factor': return Number.isInteger(v) ? String(v) : v.toFixed(2);
      default: return v.toFixed(2) + (UNITS[type] ? ' ' + UNITS[type] : '');
    }
  }
  /* wartość do wykresów i CSV: liczba w jednostce podstawowej (temperatura już w °C lub °F) */
  const plain = (type, v, f) => (type === 'temp' && f ? cToF(v) : v);

  /* ---------- normalizacja wierszy z pomocnika / Androida ----------
     wiersz: [id, sprzęt, typ sprzętu, typ czujnika, nazwa, wartość] */
  function normalizeRows(rows) {
    const out = [], seen = new Set();
    if (!Array.isArray(rows)) return out;
    for (const r of rows) {
      if (out.length >= MAX_SENSORS) break;
      if (!Array.isArray(r) || r.length < 6) continue;
      let type = String(r[3] || '').toLowerCase();
      if (type === 'temperature') type = 'temp';
      if (!UNITS.hasOwnProperty(type) || !num(r[5])) continue;
      const id = str(r[0], 160);
      if (!id || seen.has(id)) continue;
      seen.add(id);
      out.push({ id, hw: str(r[1], 100) || '?', hwType: hwKind(r[2]), type, name: str(r[4], 100) || id, value: r[5] });
    }
    return out;
  }
  function parseHelperLine(line) {
    let o;
    try { o = JSON.parse(line); } catch (e) { return null; }
    if (!o || typeof o !== 'object' || o.v !== 1) return null;
    return { driver: !!o.driver, admin: !!o.admin, sensors: normalizeRows(o.s) };
  }

  /* ---------- historia (bufor kołowy) ---------- */
  class History {
    constructor(cap) {
      this.cap = cap || 3600; this.times = new Float64Array(this.cap); this.n = 0; this.head = 0;
      this.data = new Map(); this.meta = new Map(); this.minmax = new Map();
    }
    push(t, sensors) {
      const i = this.head;
      this.times[i] = t;
      for (const a of this.data.values()) a[i] = NaN;
      for (const s of sensors) {
        if (!num(s.value)) continue;
        let a = this.data.get(s.id);
        if (!a) { if (this.data.size >= MAX_SENSORS) continue; a = new Float32Array(this.cap).fill(NaN); this.data.set(s.id, a); }
        a[i] = s.value;
        this.meta.set(s.id, { id: s.id, hw: s.hw, hwType: s.hwType, type: s.type, name: s.name });
        const m = this.minmax.get(s.id);
        if (!m) this.minmax.set(s.id, { min: s.value, max: s.value });
        else { if (s.value < m.min) m.min = s.value; if (s.value > m.max) m.max = s.value; }
      }
      this.head = (i + 1) % this.cap; if (this.n < this.cap) this.n++;
    }
    /* dane jednego czujnika od chwili sinceT: { t:[], v:[] } (puste miejsca = NaN) */
    series(id, sinceT) {
      const a = this.data.get(id), t = [], v = [];
      if (!a) return { t, v };
      const start = (this.head - this.n + this.cap) % this.cap;
      for (let k = 0; k < this.n; k++) {
        const i = (start + k) % this.cap;
        if (sinceT != null && this.times[i] < sinceT) continue;
        t.push(this.times[i]); v.push(a[i]);
      }
      return { t, v };
    }
    stats(id) { return this.minmax.get(id) || null; }
    clear() { this.n = 0; this.head = 0; this.data.clear(); this.meta.clear(); this.minmax.clear(); }
  }

  /* ---------- CSV: czas + wybrane czujniki, co stepMs ---------- */
  function csv(hist, ids, sinceT, stepMs, f) {
    const q = (s) => '"' + String(s == null ? '' : s).replace(/"/g, '""') + '"';
    const cols = ids.filter((id) => hist.data.has(id));
    const head = ['time_iso'].concat(cols.map((id) => { const m = hist.meta.get(id); return (m.hw + ' / ' + m.name + ' [' + unit(m.type, { f }) + ']'); })).map(q).join(',');
    const ser = cols.map((id) => hist.series(id, sinceT));
    const lines = [head];
    const ts = cols.length ? ser[0].t : [];
    let last = -Infinity;
    for (let k = 0; k < ts.length; k++) {
      if (ts[k] - last < (stepMs || 0) - 1) continue;
      last = ts[k];
      const row = [new Date(ts[k]).toISOString()];
      cols.forEach((id, c) => { const v = ser[c].v[k]; row.push(num(v) && isFinite(v) ? +plain(hist.meta.get(id).type, v, f).toFixed(3) : ''); });
      lines.push(row.map(q).join(','));
    }
    return lines.join('\r\n') + '\r\n';
  }

  /* ---------- alarmy ----------
     reguła: { id, name, target:'temp'|'id:<czujnik>', op:'gt'|'lt', value, secs, on } */
  const isDistance = (s) => /tjmax|distance|odległ/i.test(s.name);
  function matches(rule, s) {
    if (rule.target === 'temp') return s.type === 'temp' && !isDistance(s) && num(s.value) && s.value > -50 && s.value < 250;
    if (typeof rule.target === 'string' && rule.target.startsWith('id:')) return s.id === rule.target.slice(3) && num(s.value);
    return false;
  }
  function newAlertState() { return { since: {}, active: {} }; }
  function evalRules(rules, sensors, st, now) {
    const events = [];
    for (const rule of rules || []) {
      if (!rule || !rule.on || !num(rule.value)) continue;
      const gt = rule.op !== 'lt', hyst = 2, need = Math.max(0, +rule.secs || 0) * 1000;
      for (const s of sensors) {
        if (!matches(rule, s)) continue;
        const key = rule.id + '|' + s.id;
        const cond = gt ? s.value >= rule.value : s.value <= rule.value;
        if (cond) {
          if (st.since[key] == null) st.since[key] = now;
          if (!st.active[key] && now - st.since[key] >= need) { st.active[key] = true; events.push({ kind: 'on', rule, sensor: s, value: s.value, t: now }); }
        } else {
          delete st.since[key];
          if (st.active[key] && (gt ? s.value < rule.value - hyst : s.value > rule.value + hyst)) { delete st.active[key]; events.push({ kind: 'off', rule, sensor: s, value: s.value, t: now }); }
        }
      }
    }
    return events;
  }
  const DEFAULT_RULES = [
    { id: 'r-temp90', name: 'Temperatura', target: 'temp', op: 'gt', value: 90, secs: 5, on: true },
  ];

  /* ---------- nazwy z biblioteki czujników (angielskie) na klucze tłumaczeń ---------- */
  const NAMES = { 'CPU Total': 'Procesor – razem', 'CPU Core Max': 'Najbardziej obciążony rdzeń', 'CPU Package': 'Cały procesor', 'CPU Cores': 'Rdzenie', 'CPU Graphics': 'Grafika w procesorze', 'CPU Memory': 'Pamięć', 'CPU Platform': 'Cała platforma', 'Core Max': 'Najcieplejszy rdzeń', 'Core Average': 'Średnia rdzeni', 'Bus Speed': 'Szyna',
    'Memory': 'Pamięć', 'Virtual Memory': 'Pamięć wirtualna', 'Memory Used': 'Używana', 'Memory Available': 'Dostępna', 'Virtual Memory Used': 'Używana', 'Virtual Memory Available': 'Dostępna',
    'Used Space': 'Zajęte miejsce', 'Free Space': 'Wolne miejsce', 'Total Space': 'Pojemność', 'Read Activity': 'Odczyt', 'Write Activity': 'Zapis', 'Total Activity': 'Aktywność', 'Read Rate': 'Odczyt', 'Write Rate': 'Zapis', 'Data Read': 'Odczytano łącznie', 'Data Written': 'Zapisano łącznie', 'Life': 'Pozostała trwałość', 'Remaining Life': 'Pozostała trwałość', 'Percentage Used': 'Zużycie', 'Available Spare': 'Zapas komórek', 'Available Spare Threshold': 'Próg zapasu komórek', 'Power On Hours': 'Czas pracy', 'Power On Count': 'Liczba włączeń', 'Power Cycle Count': 'Liczba włączeń', 'Composite Temperature': 'Temperatura', 'Temperature': 'Temperatura', 'Warning Temperature': 'Próg ostrzegawczy', 'Critical Temperature': 'Próg krytyczny', 'Warning Composite': 'Próg ostrzegawczy', 'Critical Composite': 'Próg krytyczny',
    'Charge Level': 'Naładowanie', 'Degradation Level': 'Zużycie', 'Designed Capacity': 'Pojemność fabryczna', 'Fully-Charged Capacity': 'Pojemność po naładowaniu', 'Full Charged Capacity': 'Pojemność po naładowaniu', 'Remaining Capacity': 'Pozostało', 'Voltage': 'Napięcie', 'Charge Rate': 'Moc ładowania', 'Discharge Rate': 'Moc rozładowania', 'Charge Current': 'Prąd ładowania', 'Discharge Current': 'Prąd rozładowania', 'Charge/Discharge Rate': 'Moc ładowania', 'Charge/Discharge Current': 'Prąd ładowania', 'Remaining Time (Estimated)': 'Pozostały czas (szacunek)',
    'Upload Speed': 'Wysyłanie', 'Download Speed': 'Pobieranie', 'Data Uploaded': 'Wysłano', 'Data Downloaded': 'Pobrano', 'Network Utilization': 'Wykorzystanie łącza' };
  const HWNAMES = { 'Total Memory': 'Pamięć', 'Virtual Memory': 'Pamięć wirtualna', 'Generic Memory': 'Pamięć' };
  /* kolejność grup w drzewie czujników */
  const TGROUPS = [['Temperatury', ['temp']], ['Obciążenie', ['load']], ['Poziomy', ['level', 'humidity']], ['Zegary', ['clock', 'frequency']], ['Moc', ['power']], ['Napięcie', ['voltage']], ['Prąd', ['current']], ['Wentylatory', ['fan', 'control']], ['Szybkość', ['throughput', 'flow']], ['Ilość danych', ['data', 'smalldata']], ['Energia', ['energy']], ['Inne', ['timespan', 'factor', 'noise', 'timing', 'conductivity']]];

  /* ---------- wybór najważniejszych odczytów (kafelki) ---------- */
  function pickTiles(sensors) {
    const by = (fn) => sensors.filter(fn);
    const best = (list, prefs, fallback) => {
      for (const re of prefs) { const x = list.find((s) => re.test(s.name)); if (x) return x; }
      return fallback ? fallback(list) : null;
    };
    const maxOf = (list) => list.reduce((a, s) => (!a || s.value > a.value ? s : a), null);
    const cpuT = by((s) => s.hwType === 'cpu' && s.type === 'temp' && !isDistance(s) && s.value > 0);
    const gpuT = by((s) => s.hwType === 'gpu' && s.type === 'temp' && s.value > 0);
    const cpuL = by((s) => s.hwType === 'cpu' && s.type === 'load');
    const mem = by((s) => s.hwType === 'memory' && s.type === 'load');
    const bat = by((s) => s.hwType === 'battery' && s.type === 'level');
    const batT = by((s) => s.hwType === 'battery' && s.type === 'temp');
    const dskT = by((s) => s.hwType === 'storage' && s.type === 'temp' && s.value > 0 && !/warning|critical|limit/i.test(s.name));
    const pwr = by((s) => s.hwType === 'cpu' && s.type === 'power');
    const clk = by((s) => s.hwType === 'cpu' && s.type === 'clock' && !/bus/i.test(s.name));
    const sysT = by((s) => s.type === 'temp' && s.hwType !== 'cpu' && s.hwType !== 'gpu' && s.hwType !== 'storage' && s.hwType !== 'battery' && !isDistance(s) && s.value > 0);
    const out = [];
    const add = (key, s) => { if (s) out.push({ key, sensor: s }); };
    add('CPU', best(cpuT, [/package|tctl|tdie/i, /core.*max|average|cpu/i], maxOf));
    add('Obciążenie CPU', best(cpuL, [/razem|total/i], (l) => l[0]));
    add('Zegar', best(clk, [/^zegar procesora$/i], maxOf));
    add('Moc procesora', best(pwr, [/package/i], maxOf));
    add('GPU', best(gpuT, [/core|gpu|edge|junction/i], maxOf));
    add('Pamięć', mem.find((x) => /^total memory$/i.test(x.hw)) || mem.find((x) => x.hw === 'Pamięć') || mem[0]);
    add('Bateria', best(bat, [/^charge level$/i, /naładow/i], (l) => l.find((x) => !/degrad|wear|zużyci|zdrowia/i.test(x.name)) || null));
    add('Temperatura baterii', batT[0]);
    add('Dysk', maxOf(dskT));
    if (!cpuT.length && !gpuT.length && !dskT.length) add('Temperatura', maxOf(sysT));
    return out;
  }

  /* ====================== Linux ====================== */
  function parseProcStat(text) {
    const res = {};
    for (const l of String(text || '').split('\n')) {
      const m = /^(cpu\d*)\s+(.+)$/.exec(l);
      if (!m) continue;
      const a = m[2].trim().split(/\s+/).map(Number);
      if (a.length < 4 || a.some((x) => !isFinite(x))) continue;
      const idle = a[3] + (a[4] || 0), total = a.slice(0, 8).reduce((x, y) => x + y, 0);
      res[m[1]] = { idle, total };
    }
    return res;
  }
  function cpuLoads(prev, cur) {
    const out = {};
    if (!prev) return out;
    for (const k of Object.keys(cur)) {
      if (!prev[k]) continue;
      const dt = cur[k].total - prev[k].total, di = cur[k].idle - prev[k].idle;
      if (dt > 0) out[k] = Math.max(0, Math.min(100, (1 - di / dt) * 100));
    }
    return out;
  }
  function parseMeminfo(text) {
    const r = {};
    for (const l of String(text || '').split('\n')) { const m = /^(\w+):\s+(\d+)/.exec(l); if (m) r[m[1]] = +m[2] * 1024; }
    return r;
  }
  function memSensors(mi) {
    const out = [], GB = 1073741824;
    if (!mi || !mi.MemTotal) return out;
    const avail = mi.MemAvailable != null ? mi.MemAvailable : (mi.MemFree || 0) + (mi.Buffers || 0) + (mi.Cached || 0);
    const used = mi.MemTotal - avail;
    out.push({ id: 'mem/load', hw: 'Pamięć', hwType: 'memory', type: 'load', name: 'Pamięć', value: used / mi.MemTotal * 100 });
    out.push({ id: 'mem/used', hw: 'Pamięć', hwType: 'memory', type: 'data', name: 'Pamięć używana', value: used / GB });
    out.push({ id: 'mem/avail', hw: 'Pamięć', hwType: 'memory', type: 'data', name: 'Pamięć dostępna', value: avail / GB });
    if (mi.SwapTotal) {
      out.push({ id: 'mem/swap', hw: 'Pamięć', hwType: 'memory', type: 'load', name: 'Plik wymiany', value: (mi.SwapTotal - (mi.SwapFree || 0)) / mi.SwapTotal * 100 });
    }
    return out;
  }
  const chipHw = (name) => /coretemp|k10temp|zenpower|cpu_thermal|intel_pkg|fam15h|via_cputemp/i.test(name) ? 'cpu' : /amdgpu|radeon|nouveau|i915|xe$|nvidia/i.test(name) ? 'gpu' : /nvme|drivetemp|sd\w*|ata/i.test(name) ? 'storage' : /^bat|battery|ucsi|ac$/i.test(name) ? 'battery' : /iwlwifi|ath|mt76|rtw|r8169|igc|e1000|bnxt|cdc_ncm/i.test(name) ? 'network' : /acpitz|nct|it8|w83|asus|dell|thinkpad|hp_|lenovo|msi|gigabyte|pch|ec_/i.test(name) ? 'board' : 'other';

  /* fsx: { read(path) -> string|null, list(dir) -> [nazwa], statfs?(path) -> {total,free} }
     state: obiekt zachowujący poprzedni odczyt /proc/stat */
  function readLinux(fsx, state) {
    const out = [];
    const n = (p) => { const s = fsx.read(p); if (s == null) return null; const v = parseFloat(String(s).trim()); return isFinite(v) ? v : null; };
    const add = (id, hw, hwType, type, name, value) => { if (num(value) && out.length < MAX_SENSORS) out.push({ id, hw, hwType, type, name, value }); };

    // procesor: obciążenie
    const cur = parseProcStat(fsx.read('/proc/stat'));
    const loads = cpuLoads(state.stat, cur); state.stat = cur;
    if (loads.cpu != null) add('cpu/load/total', 'CPU', 'cpu', 'load', 'Procesor – razem', loads.cpu);
    Object.keys(loads).filter((k) => k !== 'cpu').sort((a, b) => +a.slice(3) - +b.slice(3)).forEach((k) => add('cpu/load/' + k, 'CPU', 'cpu', 'load', 'Rdzeń ' + k.slice(3), loads[k]));
    // częstotliwości
    for (const c of (fsx.list('/sys/devices/system/cpu') || []).filter((x) => /^cpu\d+$/.test(x)).sort((a, b) => +a.slice(3) - +b.slice(3))) {
      const khz = n('/sys/devices/system/cpu/' + c + '/cpufreq/scaling_cur_freq');
      if (khz != null) add('cpu/clock/' + c, 'CPU', 'cpu', 'clock', 'Rdzeń ' + c.slice(3), khz / 1000);
    }
    // pamięć
    for (const s of memSensors(parseMeminfo(fsx.read('/proc/meminfo')))) out.push(s);

    // hwmon
    const hw = fsx.list('/sys/class/hwmon') || [];
    const seenName = {};
    for (const h of hw.filter((x) => /^hwmon\d+$/.test(x)).sort((a, b) => +a.slice(5) - +b.slice(5))) {
      const base = '/sys/class/hwmon/' + h + '/';
      const chip = String(fsx.read(base + 'name') || h).trim();
      seenName[chip] = (seenName[chip] || 0) + 1;
      const label = chip + (seenName[chip] > 1 ? ' #' + seenName[chip] : '');
      const kind = chipHw(chip);
      for (const f of (fsx.list(base.slice(0, -1)) || []).sort()) {
        let m;
        if ((m = /^temp(\d+)_input$/.exec(f))) {
          const v = n(base + f); if (v == null || v <= -100000 || v > 400000) continue;
          const lb = fsx.read(base + 'temp' + m[1] + '_label');
          add('hwmon/' + h + '/' + f, label, kind, 'temp', lb ? String(lb).trim() : 'Temp ' + m[1], v / 1000);
        } else if ((m = /^fan(\d+)_input$/.exec(f))) {
          const v = n(base + f); if (v == null) continue;
          const lb = fsx.read(base + 'fan' + m[1] + '_label');
          add('hwmon/' + h + '/' + f, label, kind, 'fan', lb ? String(lb).trim() : 'Fan ' + m[1], v);
        } else if ((m = /^in(\d+)_input$/.exec(f))) {
          const v = n(base + f); if (v == null) continue;
          const lb = fsx.read(base + 'in' + m[1] + '_label');
          add('hwmon/' + h + '/' + f, label, kind, 'voltage', lb ? String(lb).trim() : 'In ' + m[1], v / 1000);
        } else if ((m = /^power(\d+)_(input|average)$/.exec(f))) {
          const v = n(base + f); if (v == null) continue;
          const lb = fsx.read(base + 'power' + m[1] + '_label');
          add('hwmon/' + h + '/' + f, label, kind, 'power', lb ? String(lb).trim() : 'Power ' + m[1], v / 1e6);
        } else if ((m = /^curr(\d+)_input$/.exec(f))) {
          const v = n(base + f); if (v == null) continue;
          add('hwmon/' + h + '/' + f, label, kind, 'current', 'Curr ' + m[1], v / 1000);
        } else if ((m = /^freq(\d+)_input$/.exec(f))) {
          const v = n(base + f); if (v == null) continue;
          const lb = fsx.read(base + 'freq' + m[1] + '_label');
          add('hwmon/' + h + '/' + f, label, kind, 'clock', lb ? String(lb).trim() : 'Freq ' + m[1], v / 1e6);
        }
      }
    }
    // strefy termiczne (ACPI i inne)
    for (const z of (fsx.list('/sys/class/thermal') || []).filter((x) => /^thermal_zone\d+$/.test(x)).sort((a, b) => +a.slice(12) - +b.slice(12))) {
      const type = String(fsx.read('/sys/class/thermal/' + z + '/type') || z).trim();
      if (/^x86_pkg_temp$/i.test(type)) continue; // powtarza coretemp
      const v = n('/sys/class/thermal/' + z + '/temp');
      if (v != null && v > -100000 && v < 400000) add('thermal/' + z, 'Strefy termiczne', 'board', 'temp', type, v / 1000);
    }
    // bateria
    for (const b of (fsx.list('/sys/class/power_supply') || []).sort()) {
      const base = '/sys/class/power_supply/' + b + '/';
      if (String(fsx.read(base + 'type') || '').trim() !== 'Battery') continue;
      const cap = n(base + 'capacity'); if (cap != null) add('bat/' + b + '/cap', 'Bateria', 'battery', 'level', 'Poziom naładowania', cap);
      const volt = n(base + 'voltage_now'); if (volt != null) add('bat/' + b + '/v', 'Bateria', 'battery', 'voltage', 'Napięcie', volt / 1e6);
      const cur2 = n(base + 'current_now'); if (cur2 != null) add('bat/' + b + '/a', 'Bateria', 'battery', 'current', 'Prąd', cur2 / 1e6);
      const pw = n(base + 'power_now'); if (pw != null) add('bat/' + b + '/w', 'Bateria', 'battery', 'power', 'Moc', pw / 1e6);
      const bt = n(base + 'temp'); if (bt != null) add('bat/' + b + '/t', 'Bateria', 'battery', 'temp', 'Temperatura baterii', bt / 10);
      const full = n(base + 'energy_full') != null ? [n(base + 'energy_full'), n(base + 'energy_full_design')] : [n(base + 'charge_full'), n(base + 'charge_full_design')];
      if (full[0] && full[1]) add('bat/' + b + '/health', 'Bateria', 'battery', 'level', 'Stan zdrowia baterii', Math.min(100, full[0] / full[1] * 100));
    }
    // miejsce na dysku
    if (fsx.statfs) {
      const d = fsx.statfs('/');
      if (d && d.total > 0) add('disk/root', 'Dysk', 'storage', 'load', 'Zajęte miejsce (/)', (1 - d.free / d.total) * 100);
    }
    return out;
  }

  /* nvidia-smi --query-gpu=name,temperature.gpu,utilization.gpu,memory.used,memory.total,power.draw,fan.speed --format=csv,noheader,nounits */
  function parseNvidiaSmi(text) {
    const out = [];
    String(text || '').split('\n').forEach((l, i) => {
      const c = l.split(',').map((x) => x.trim());
      if (c.length < 7 || !c[0]) return;
      const nm = str(c[0], 60), v = (k) => { const x = parseFloat(c[k]); return isFinite(x) ? x : null; };
      const add = (k, type, name, val) => { if (val != null) out.push({ id: 'nvsmi/' + i + '/' + k, hw: nm, hwType: 'gpu', type, name, value: val }); };
      add('t', 'temp', 'GPU Core', v(1)); add('l', 'load', 'GPU Core', v(2));
      add('mu', 'smalldata', 'Pamięć używana', v(3)); add('mt', 'smalldata', 'Pamięć razem', v(4));
      add('p', 'power', 'GPU Power', v(5)); add('f', 'control', 'Wentylator', v(6));
    });
    return out;
  }

  /* ====================== reszta (podstawowy tryb z modułu os) ====================== */
  function cpuFromOs(prev, cpus) {
    const tot = (c) => { const t = c.times; return { idle: t.idle, total: t.user + t.nice + t.sys + t.idle + t.irq }; };
    const cur = {}; cpus.forEach((c, i) => { cur['cpu' + i] = tot(c); });
    const sum = Object.values(cur).reduce((a, x) => ({ idle: a.idle + x.idle, total: a.total + x.total }), { idle: 0, total: 0 });
    cur.cpu = sum;
    const loads = cpuLoads(prev, cur), out = [];
    if (loads.cpu != null) out.push({ id: 'cpu/load/total', hw: 'CPU', hwType: 'cpu', type: 'load', name: 'Procesor – razem', value: loads.cpu });
    cpus.forEach((c, i) => { if (loads['cpu' + i] != null) out.push({ id: 'cpu/load/cpu' + i, hw: 'CPU', hwType: 'cpu', type: 'load', name: 'Rdzeń ' + i, value: loads['cpu' + i] }); });
    return { cur, sensors: out };
  }
  function memFromOs(total, free) {
    return memSensors({ MemTotal: total, MemAvailable: free });
  }

  return { NAMES, HWNAMES, TGROUPS, UNITS, TYPES, HW, MAX_SENSORS, cToF, adminOnStart, hwKind, unit, fmtValue, plain, normalizeRows, parseHelperLine, History, csv, matches, newAlertState, evalRules, DEFAULT_RULES,
    pickTiles, parseProcStat, cpuLoads, parseMeminfo, memSensors, readLinux, parseNvidiaSmi, cpuFromOs, memFromOs, isDistance };
});

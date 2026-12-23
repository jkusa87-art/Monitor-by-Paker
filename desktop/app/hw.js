/* Monitor by Paker — opis sprzętu (procesor, płyta, pamięć, grafika, dyski, system).
   Programy przekazują surowe dane (rozkaz CPUID, tablice SMBIOS, /proc i /sys, właściwości Androida), a tu są tłumaczone na czytelne pola. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PakerHw = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const SOCKETS = { 13: '423', 14: 'A (Socket 462)', 15: '478', 16: '754', 17: '940', 18: '939', 19: 'mPGA604', 20: 'LGA771', 21: 'LGA775', 22: 'S1', 23: 'AM2', 24: 'F (1207)', 25: 'LGA1366', 26: 'G34', 27: 'AM3', 28: 'C32', 29: 'LGA1156', 30: 'LGA1567', 31: 'PGA988A', 32: 'BGA1288', 33: 'rPGA988B', 34: 'BGA1023', 35: 'BGA1224', 36: 'BGA1155', 37: 'LGA1356', 38: 'LGA2011', 39: 'FS1', 40: 'FS2', 41: 'FM1', 42: 'FM2', 43: 'LGA2011-3', 44: 'LGA1356-3', 45: 'LGA1150', 46: 'BGA1168', 47: 'BGA1234', 48: 'BGA1364', 49: 'AM4', 50: 'LGA1151', 51: 'BGA1356', 52: 'BGA1440', 53: 'BGA1515', 54: 'LGA3647-1', 55: 'SP3', 56: 'SP3r2', 57: 'LGA2066', 58: 'BGA1392', 59: 'BGA1510', 60: 'BGA1528', 61: 'LGA4189', 62: 'LGA1200', 63: 'LGA4677', 64: 'LGA1700', 65: 'BGA1744', 66: 'BGA1781', 67: 'BGA1211', 68: 'BGA2422', 69: 'LGA1211', 70: 'LGA2422', 71: 'LGA5773', 72: 'BGA5773' };
  Object.assign(SOCKETS, { 73: 'AM5', 74: 'SP5', 75: 'SP6', 76: 'BGA883', 77: 'BGA1190', 78: 'BGA4129', 79: 'LGA4710', 80: 'LGA7529' });
  const MEM = { 0x12: 'DDR', 0x13: 'DDR2', 0x14: 'DDR2 FB-DIMM', 0x18: 'DDR3', 0x1A: 'DDR4', 0x1B: 'LPDDR', 0x1C: 'LPDDR2', 0x1D: 'LPDDR3', 0x1E: 'LPDDR4', 0x20: 'HBM', 0x21: 'HBM2', 0x22: 'DDR5', 0x23: 'LPDDR5' };
  const FORM = { 0x03: 'SIMM', 0x09: 'DIMM', 0x0B: 'Row of chips', 0x0C: 'RIMM', 0x0D: 'SO-DIMM', 0x0E: 'SRIMM', 0x0F: 'FB-DIMM', 0x10: 'Die' };
  const CHASSIS = { 3: 'Desktop', 4: 'Low Profile Desktop', 5: 'Pizza Box', 6: 'Mini Tower', 7: 'Tower', 8: 'Portable', 9: 'Laptop', 10: 'Notebook', 13: 'All in One', 14: 'Sub Notebook', 15: 'Space-saving', 17: 'Server', 23: 'Rack', 30: 'Tablet', 31: 'Convertible', 32: 'Detachable', 35: 'Mini PC', 36: 'Stick PC' };

  /* rodzina 6 Intela: model -> [nazwa kodowa, proces]; litery przy numerze kroku rozróżniają te same modele */
  const INTEL = {
    0x0F: ['Core 2 (Merom/Conroe)', '65 nm'], 0x17: ['Core 2 (Penryn/Wolfdale)', '45 nm'], 0x1A: ['Nehalem', '45 nm'], 0x1E: ['Nehalem', '45 nm'], 0x25: ['Westmere', '32 nm'], 0x2C: ['Westmere', '32 nm'],
    0x2A: ['Sandy Bridge', '32 nm'], 0x2D: ['Sandy Bridge-E', '32 nm'], 0x3A: ['Ivy Bridge', '22 nm'], 0x3E: ['Ivy Bridge-E', '22 nm'],
    0x3C: ['Haswell', '22 nm'], 0x45: ['Haswell-ULT', '22 nm'], 0x46: ['Haswell', '22 nm'], 0x3F: ['Haswell-E', '22 nm'], 0x3D: ['Broadwell', '14 nm'], 0x47: ['Broadwell', '14 nm'], 0x4F: ['Broadwell-E', '14 nm'], 0x56: ['Broadwell-DE', '14 nm'],
    0x4E: ['Skylake', '14 nm'], 0x5E: ['Skylake', '14 nm'], 0x55: (s) => [s >= 10 ? 'Cooper Lake' : s >= 5 ? 'Cascade Lake' : 'Skylake-X', '14 nm'],
    0x8E: (s) => [s <= 9 ? 'Kaby Lake' : s === 10 ? 'Kaby Lake-R / Coffee Lake' : s === 11 ? 'Whiskey Lake' : 'Comet Lake / Whiskey Lake', '14 nm'], 0x9E: (s) => [s <= 9 ? 'Kaby Lake' : 'Coffee Lake', '14 nm'],
    0xA5: ['Comet Lake', '14 nm'], 0xA6: ['Comet Lake', '14 nm'], 0x66: ['Cannon Lake', '10 nm'], 0x7D: ['Ice Lake', '10 nm'], 0x7E: ['Ice Lake', '10 nm'], 0x6A: ['Ice Lake-SP', '10 nm'], 0x6C: ['Ice Lake-D', '10 nm'],
    0x8C: ['Tiger Lake', '10 nm'], 0x8D: ['Tiger Lake-H', '10 nm'], 0xA7: ['Rocket Lake', '14 nm'], 0x97: ['Alder Lake-S', '10 nm (Intel 7)'], 0x9A: ['Alder Lake', '10 nm (Intel 7)'], 0xBE: ['Alder Lake-N', '10 nm (Intel 7)'],
    0xB7: ['Raptor Lake-S', '10 nm (Intel 7)'], 0xBA: ['Raptor Lake', '10 nm (Intel 7)'], 0xBF: ['Raptor Lake-S', '10 nm (Intel 7)'], 0xAA: ['Meteor Lake', 'Intel 4'], 0xAC: ['Meteor Lake', 'Intel 4'],
    0xBD: ['Lunar Lake', '3 nm'], 0xC5: ['Arrow Lake-H', '3 nm'], 0xC6: ['Arrow Lake-S', '3 nm'], 0xB5: ['Arrow Lake-U', 'Intel 3'], 0xCC: ['Panther Lake', 'Intel 18A'],
    0x8F: ['Sapphire Rapids', '10 nm (Intel 7)'], 0xCF: ['Emerald Rapids', '10 nm (Intel 7)'], 0xAD: ['Granite Rapids', 'Intel 3'], 0xAF: ['Sierra Forest', 'Intel 3'],
    0x37: ['Bay Trail', '22 nm'], 0x4C: ['Cherry Trail / Braswell', '14 nm'], 0x5C: ['Apollo Lake', '14 nm'], 0x7A: ['Gemini Lake', '14 nm'], 0x9C: ['Jasper Lake', '10 nm'], 0x96: ['Elkhart Lake', '10 nm'],
  };
  const AMD = {
    0x17: { 0x01: ['Summit Ridge (Zen)', '14 nm'], 0x11: ['Raven Ridge (Zen)', '14 nm'], 0x20: ['Dali (Zen)', '14 nm'], 0x08: ['Pinnacle Ridge (Zen+)', '12 nm'], 0x18: ['Picasso (Zen+)', '12 nm'], 0x31: ['Rome / Castle Peak (Zen 2)', '7 nm'], 0x60: ['Renoir (Zen 2)', '7 nm'], 0x68: ['Lucienne (Zen 2)', '7 nm'], 0x71: ['Matisse (Zen 2)', '7 nm'], 0x90: ['Van Gogh (Zen 2)', '7 nm'], 0xA0: ['Mendocino (Zen 2)', '6 nm'] },
    0x19: { 0x01: ['Milan (Zen 3)', '7 nm'], 0x08: ['Chagall (Zen 3)', '7 nm'], 0x21: ['Vermeer (Zen 3)', '7 nm'], 0x44: ['Rembrandt (Zen 3+)', '6 nm'], 0x50: ['Cezanne / Barceló (Zen 3)', '7 nm'], 0x61: ['Raphael (Zen 4)', '5 nm'], 0x74: ['Phoenix (Zen 4)', '4 nm'], 0x75: ['Phoenix (Zen 4)', '4 nm'], 0x78: ['Phoenix 2 (Zen 4)', '4 nm'], 0x7C: ['Hawk Point (Zen 4)', '4 nm'], 0x11: ['Genoa (Zen 4)', '5 nm'], 0x18: ['Storm Peak (Zen 4)', '5 nm'] },
    0x1A: { 0x02: ['Turin (Zen 5)', '4 nm'], 0x24: ['Strix Point (Zen 5)', '4 nm'], 0x44: ['Granite Ridge (Zen 5)', '4 nm'], 0x60: ['Krackan Point (Zen 5)', '4 nm'], 0x70: ['Strix Halo (Zen 5)', '4 nm'] },
  };
  const ARM = { 0xd03: 'Cortex-A53', 0xd04: 'Cortex-A35', 0xd05: 'Cortex-A55', 0xd07: 'Cortex-A57', 0xd08: 'Cortex-A72', 0xd09: 'Cortex-A73', 0xd0a: 'Cortex-A75', 0xd0b: 'Cortex-A76', 0xd0c: 'Neoverse N1', 0xd0d: 'Cortex-A77', 0xd41: 'Cortex-A78', 0xd44: 'Cortex-X1', 0xd46: 'Cortex-A510', 0xd47: 'Cortex-A710', 0xd48: 'Cortex-X2', 0xd4d: 'Cortex-A715', 0xd4e: 'Cortex-X3', 0xd80: 'Cortex-A520', 0xd81: 'Cortex-A720', 0xd82: 'Cortex-X4', 0xd85: 'Cortex-X925', 0xd87: 'Cortex-A725' };

  const hex = (n, w) => '0x' + (n >>> 0).toString(16).toUpperCase().padStart(w || 1, '0');
  const clean = (s) => { s = String(s == null ? '' : s).replace(/\((R|TM)\)/gi, '').replace(/[\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim(); return /^(to be filled.*|default string|not (specified|available|provided|applicable).*|system (manufacturer|product name|version|serial number)|unknown|none|n\/a|0+|x\.x|o\.e\.m\.?|undefined)$/i.test(s) ? '' : s.slice(0, 160); };
  const size = (b) => { if (!b) return ''; const u = ['B', 'KB', 'MB', 'GB', 'TB']; let i = 0; while (b >= 1024 && i < 4) { b /= 1024; i++; } return +b.toFixed(b < 10 && i > 1 ? 2 : b < 100 && i > 1 ? 1 : 0) + ' ' + u[i]; };
  const dsize = (b) => (!b ? '' : b >= 1e12 ? +(b / 1e12).toFixed(2) + ' TB' : Math.round(b / 1e9) + ' GB');
  const mhz = (m) => (m ? (m >= 1000 ? (m / 1000).toFixed(2) + ' GHz' : Math.round(m) + ' MHz') : '');

  function codeName(vendor, fam, model, step) {
    let e = null;
    if (/Intel/i.test(vendor) && fam === 6) e = INTEL[model];
    else if (/AMD|Hygon/i.test(vendor) && AMD[fam]) e = AMD[fam][model] || (fam === 0x19 && model >= 0x40 && model <= 0x4F ? AMD[fam][0x44] : null);
    if (typeof e === 'function') e = e(step);
    return e || null;
  }

  /* ---------- rozkaz CPUID: wiersze [procesor logiczny, funkcja, podfunkcja, eax, ebx, ecx, edx] ---------- */
  function parseCpuid(rows) {
    if (!Array.isArray(rows) || !rows.length) return null;
    const map = new Map(), cpus = new Set();
    for (const r of rows) if (Array.isArray(r) && r.length === 7) { map.set(r[0] + ':' + (r[1] >>> 0) + ':' + r[2], r.slice(3).map((x) => x >>> 0)); cpus.add(r[0]); }
    const first = Math.min.apply(null, Array.from(cpus)), g = (l, s, c) => map.get((c == null ? first : c) + ':' + (l >>> 0) + ':' + (s || 0)) || null;
    const txt = (n) => String.fromCharCode(n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24 & 255);
    const l0 = g(0), l1 = g(1); if (!l0 || !l1) return null;
    const vendor = txt(l0[1]) + txt(l0[3]) + txt(l0[2]);
    let fam = l1[0] >>> 8 & 15, model = l1[0] >>> 4 & 15; const step = l1[0] & 15, ef = l1[0] >>> 20 & 255, em = l1[0] >>> 16 & 15;
    if (fam === 6 || fam === 15) model += em << 4; if (fam === 15) fam += ef;
    const brand = clean([0x80000002, 0x80000003, 0x80000004].map((l) => (g(l) || []).map(txt).join('')).join('').replace(/\u0000/g, ''));
    const l7 = g(7, 0) || [0, 0, 0, 0], l71 = g(7, 1) || [0, 0, 0, 0], e1 = g(0x80000001) || [0, 0, 0, 0], bit = (v, b) => (v >>> b & 1) === 1;
    const ins = [];
    const add = (c, n) => { if (c) ins.push(n); };
    add(bit(l1[3], 23), 'MMX'); add(bit(l1[3], 25), 'SSE'); add(bit(l1[3], 26), 'SSE2'); add(bit(l1[2], 0), 'SSE3'); add(bit(l1[2], 9), 'SSSE3'); add(bit(l1[2], 19), 'SSE4.1'); add(bit(l1[2], 20), 'SSE4.2'); add(bit(e1[2], 6) && /AMD/.test(vendor), 'SSE4A');
    add(bit(e1[3], 29), 'x86-64'); add(bit(l1[2], 25), 'AES'); add(bit(l1[2], 28), 'AVX'); add(bit(l7[1], 5), 'AVX2'); add(bit(l71[0], 4), 'AVX-VNNI'); add(bit(l7[1], 16), 'AVX-512'); add(bit(l1[2], 12), 'FMA3'); add(bit(l7[1], 29), 'SHA'); add(bit(l7[1], 3) && bit(l7[1], 8), 'BMI1/2');
    const virt = bit(l1[2], 5) ? 'VT-x' : bit(e1[2], 2) ? 'AMD-V' : '';
    /* rdzenie i pamięć podręczna z całego układu */
    const cores = new Map(), caches = new Map(); let threads = 0;
    for (const c of Array.from(cpus).sort((a, b) => a - b)) {
      if (!g(0xB, 0, c) && !g(1, 0, c)) continue;
      threads++;
      const b = g(0xB, 0, c), topo = b && b[1] ? b : null, amd = g(0x8000001E, 0, c);
      const apic = topo ? topo[3] : (g(1, 0, c) || l1)[1] >>> 24;
      const shift = topo ? topo[0] & 31 : amd && (amd[1] >>> 8 & 255) > 0 ? 1 : 0;
      const kind = (g(0x1A, 0, c) || [0])[0] >>> 24; /* 0x40 = wydajny (P), 0x20 = oszczędny (E) */
      cores.set(apic >>> shift, kind);
      const leaf = g(0x8000001D, 0, c) && (g(0x8000001D, 0, c)[0] & 31) ? 0x8000001D : 4;
      for (let s = 0; s < 5; s++) {
        const r = g(leaf, s, c); if (!r || !(r[0] & 31)) break;
        const type = r[0] & 31, level = r[0] >>> 5 & 7, share = (r[0] >>> 14 & 0xFFF) + 1, sh = Math.ceil(Math.log2(share));
        const bytes = ((r[1] >>> 22) + 1) * ((r[1] >>> 12 & 0x3FF) + 1) * ((r[1] & 0xFFF) + 1) * (r[2] + 1);
        const key = level + (type === 1 ? 'd' : type === 2 ? 'i' : 'u');
        if (!caches.has(key)) caches.set(key, new Map());
        caches.get(key).set(bytes + '@' + Math.floor(apic / Math.pow(2, sh)), [bytes, (r[1] >>> 22) + 1]);
      }
    }
    const kinds = Array.from(cores.values()), P = kinds.filter((k) => k === 0x40).length, E = kinds.filter((k) => k === 0x20).length;
    const cache = {};
    for (const [k, m] of caches) {
      const by = new Map(); for (const v of m.values()) { const id = v.join('/'); by.set(id, (by.get(id) || 0) + 1); }
      cache[k] = Array.from(by).map(([id, n]) => { const p = id.split('/'); return (n > 1 || by.size > 1 ? n + ' × ' : '') + size(+p[0]) + ' (' + p[1] + '-way)'; }).join(' + ');
    }
    const f = g(0x16); const cn = codeName(vendor, fam, model, step);
    return { vendor, brand, family: fam, model, step, code: cn ? cn[0] : '', node: cn ? cn[1] : '', ins: ins.join(', '), virt, cores: cores.size, threads, P: P && E ? P : 0, E: P && E ? E : 0, cache, base: f ? f[0] & 0xFFFF : 0, max: f ? f[1] & 0xFFFF : 0, bus: f ? f[2] & 0xFFFF : 0 };
  }

  /* ---------- SMBIOS ---------- */
  function fromHex(h) { h = String(h || ''); if (h.length > 400000 || /[^0-9a-f]/i.test(h)) return new Uint8Array(0); const a = new Uint8Array(h.length >> 1); for (let i = 0; i < a.length; i++) a[i] = parseInt(h.substr(i * 2, 2), 16); return a; }
  function parseSmbios(b) {
    const out = { bios: {}, system: {}, board: {}, chassis: '', cpu: {}, slots: [], maxMem: 0 };
    let p = 0;
    while (p + 4 <= b.length) {
      const type = b[p], len = b[p + 1]; if (len < 4 || p + len > b.length) break;
      let q = p + len; const strs = []; let s = '';
      while (q < b.length) { if (b[q] === 0) { if (!s && (strs.length || b[q + 1] === 0 || b[q - 1] === 0)) { if (!strs.length) q++; break; } strs.push(s); s = ''; q++; if (b[q] === 0) break; } else { s += String.fromCharCode(b[q]); q++; } }
      const at = p, u8 = (o) => (o < len ? b[at + o] : 0), u16 = (o) => u8(o) | u8(o + 1) << 8, u32 = (o) => (u16(o) | u16(o + 2) << 16) >>> 0, st = (o) => { const n = u8(o); return n ? clean(strs[n - 1]) : ''; };
      if (type === 0) out.bios = { vendor: st(4), version: st(5), date: st(8), rel: u8(0x14) && u8(0x14) !== 255 ? u8(0x14) + '.' + u8(0x15) : '' };
      else if (type === 1) out.system = { maker: st(4), model: st(5), version: st(6), serial: st(7), sku: st(0x19), family: st(0x1A) };
      else if (type === 2 && !out.board.model) out.board = { maker: st(4), model: st(5), version: st(6), serial: st(7) };
      else if (type === 3 && !out.chassis) out.chassis = CHASSIS[u8(5) & 127] || '';
      else if (type === 4 && !out.cpu.socket && u8(0x18) & 64) { const v = u8(0x11), up = u8(0x19); out.cpu = { designation: st(4), socket: SOCKETS[up] || '', volt: v & 128 ? (v & 127) / 10 : 0, ext: u16(0x12), max: u16(0x14), cur: u16(0x16) }; }
      else if (type === 16) { const m = u32(7); if (m && m !== 0x80000000) out.maxMem += m * 1024; }
      else if (type === 17) {
        let sz = u16(0x0C), by = 0;
        if (sz && sz !== 0xFFFF) by = sz === 0x7FFF ? (u32(0x1C) & 0x7FFFFFFF) * 1048576 : sz & 0x8000 ? (sz & 0x7FFF) * 1024 : sz * 1048576;
        const spd = (o, x) => { const v = u16(o); return v === 0xFFFF ? u32(x) : v; };
        out.slots.push({ size: by, type: MEM[u8(0x12)] || '', form: FORM[u8(0x0E)] || '', slot: st(0x10), bank: st(0x11), max: spd(0x15, 0x54), speed: spd(0x20, 0x58), maker: st(0x17), serial: st(0x18), part: st(0x1A), rank: u8(0x1B) & 15, width: u16(0x0A) === 0xFFFF ? 0 : u16(0x0A), total: u16(0x08) === 0xFFFF ? 0 : u16(0x08), volt: u16(0x26) });
      }
      while (q + 1 < b.length && !(b[q] === 0)) q++;
      p = q + 1; if (type === 127) break;
    }
    return out;
  }

  /* ---------- wspólny opis: { cpu, board, mem, gpu[], mon[], disks[], net[], os } ---------- */
  function fromWindows(r) {
    const c = parseCpuid(r.cpuid) || {}, b = parseSmbios(fromHex(r.smbios)), uc = fromHex(r.ucode);
    const micro = uc.length >= 8 ? (uc[4] | uc[5] << 8 | uc[6] << 16 | uc[7] << 24) >>> 0 || (uc[0] | uc[1] << 8 | uc[2] << 16 | uc[3] << 24) >>> 0 : 0;
    return { cpu: Object.assign({ socket: b.cpu.socket || b.cpu.designation, micro: micro ? hex(micro) : '' }, c, { brand: c.brand || clean(r.cpuName), base: c.base || r.mhz || 0, bus: c.bus || b.cpu.ext || 0, max: c.max || 0 }), board: b,
      chips: (r.chips || []).map(clean).filter(Boolean), gpu: r.gpu || [], mon: r.mon || [], disks: r.disks || [], net: r.net || [], os: r.os || {}, ram: r.ram || 0 };
  }
  function fromLinux(fsx, osm) {
    const rd = (p) => clean(fsx.read(p) || ''), info = fsx.read('/proc/cpuinfo') || '', f = (k) => { const m = new RegExp('^' + k + '\\s*:\\s*(.+)$', 'm').exec(info); return m ? m[1].trim() : ''; };
    const vendor = f('vendor_id'), fam = +f('cpu family') || 0, model = +f('model') || 0, step = +f('stepping') || 0, cn = codeName(vendor, fam, model, step), fl = ' ' + (f('flags') || f('Features')) + ' ';
    const names = [['mmx', 'MMX'], ['sse', 'SSE'], ['sse2', 'SSE2'], ['pni', 'SSE3'], ['ssse3', 'SSSE3'], ['sse4_1', 'SSE4.1'], ['sse4_2', 'SSE4.2'], ['lm', 'x86-64'], ['aes', 'AES'], ['avx', 'AVX'], ['avx2', 'AVX2'], ['avx_vnni', 'AVX-VNNI'], ['avx512f', 'AVX-512'], ['fma', 'FMA3'], ['sha_ni', 'SHA'], ['asimd', 'NEON'], ['sve', 'SVE']];
    const cpuDirs = (fsx.list('/sys/devices/system/cpu') || []).filter((x) => /^cpu\d+$/.test(x)), cores = new Set(), sets = {};
    for (const d of cpuDirs) {
      const b = '/sys/devices/system/cpu/' + d + '/';
      const core = fsx.read(b + 'topology/core_id'); if (core != null) cores.add(rd(b + 'topology/physical_package_id') + ':' + String(core).trim());
      for (const i of (fsx.list(b + 'cache') || []).filter((x) => /^index\d$/.test(x))) {
        const q = b + 'cache/' + i + '/', lv = String(fsx.read(q + 'level') || '').trim(), ty = String(fsx.read(q + 'type') || '').trim(), sz = String(fsx.read(q + 'size') || '').trim(), sh = String(fsx.read(q + 'shared_cpu_list') || d).trim();
        if (!lv || !sz) continue; const k = lv + (ty === 'Data' ? 'd' : ty === 'Instruction' ? 'i' : 'u'); (sets[k] = sets[k] || new Map()).set(sh, parseInt(sz, 10) * 1024);
      }
    }
    const cache = {}; for (const k of Object.keys(sets)) { const by = new Map(); for (const v of sets[k].values()) by.set(v, (by.get(v) || 0) + 1); cache[k] = Array.from(by).sort((a, b) => b[0] - a[0]).map(([v, n]) => (n > 1 || by.size > 1 ? n + ' × ' : '') + size(v)).join(' + '); }
    const D = '/sys/class/dmi/id/', kh = (n) => (parseInt(fsx.read('/sys/devices/system/cpu/cpu0/cpufreq/' + n) || '0', 10) || 0) / 1000;
    const rel = fsx.read('/etc/os-release') || '', pn = /^PRETTY_NAME="?([^"\n]+)/m.exec(rel), mt = /MemTotal:\s+(\d+)/.exec(fsx.read('/proc/meminfo') || '');
    const disks = (fsx.list('/sys/block') || []).filter((x) => /^(sd|nvme|mmcblk|vd|hd)/.test(x)).map((x) => ({ model: rd('/sys/block/' + x + '/device/model') || x, size: (parseInt(fsx.read('/sys/block/' + x + '/size') || '0', 10) || 0) * 512, media: String(fsx.read('/sys/block/' + x + '/queue/rotational') || '').trim() === '1' ? 'HDD' : 'SSD', bus: /^nvme/.test(x) ? 'NVMe' : '', fw: rd('/sys/block/' + x + '/device/firmware_rev') })).filter((d) => d.size > 1e8);
    const net = (fsx.list('/sys/class/net') || []).filter((x) => x !== 'lo').map((x) => ({ name: x, speed: Math.max(0, parseInt(fsx.read('/sys/class/net/' + x + '/speed') || '0', 10) || 0) * 1e6 })).slice(0, 8);
    return { cpu: { vendor, brand: clean(f('model name') || f('Hardware') || (osm && osm.cpu)), family: fam, model, step, code: cn ? cn[0] : '', node: cn ? cn[1] : '', micro: f('microcode'), ins: names.filter((x) => fl.indexOf(' ' + x[0] + ' ') >= 0).map((x) => x[1]).join(', '), virt: / vmx /.test(fl) ? 'VT-x' : / svm /.test(fl) ? 'AMD-V' : '', cores: cores.size, threads: cpuDirs.length || (osm && osm.threads) || 0, cache, base: kh('base_frequency'), max: kh('cpuinfo_max_freq') },
      board: { bios: { vendor: rd(D + 'bios_vendor'), version: rd(D + 'bios_version'), date: rd(D + 'bios_date') }, system: { maker: rd(D + 'sys_vendor'), model: rd(D + 'product_name'), version: rd(D + 'product_version') }, board: { maker: rd(D + 'board_vendor'), model: rd(D + 'board_name'), version: rd(D + 'board_version') }, chassis: CHASSIS[+rd(D + 'chassis_type')] || '', cpu: {}, slots: [] },
      chips: [], gpu: [], mon: [], disks, net, os: { name: pn ? pn[1] : 'Linux', build: osm && osm.release, arch: osm && osm.arch, boot: osm && osm.boot }, ram: mt ? mt[1] * 1024 : 0 };
  }
  function fromAndroid(r) {
    const parts = {}; let cnt = 0;
    for (const m of String(r.cpuinfo || '').matchAll(/CPU part\s*:\s*0x([0-9a-f]+)/gi)) { const n = ARM[parseInt(m[1], 16)] || '0x' + m[1]; parts[n] = (parts[n] || 0) + 1; cnt++; }
    const fr = (r.max || []).filter((x) => x > 0), by = {}; fr.forEach((x) => { by[x] = (by[x] || 0) + 1; });
    const feat = (/Features\s*:\s*(.+)/.exec(r.cpuinfo || '') || [])[1] || '';
    return { cpu: { brand: clean(r.soc) || clean(r.hardware), ins: [['asimd', 'NEON'], ['aes', 'AES'], ['sha2', 'SHA'], ['atomics', 'LSE'], ['sve', 'SVE'], ['i8mm', 'I8MM']].filter((x) => (' ' + feat + ' ').indexOf(' ' + x[0] + ' ') >= 0).map((x) => x[1]).join(', '), cores: r.cores || cnt, threads: 0, cache: {}, types: Object.keys(parts).map((k) => parts[k] + ' × ' + k).join(' + '),
      max: fr.length ? Math.max.apply(null, fr) / 1000 : 0, clocks: Object.keys(by).length > 1 ? Object.keys(by).sort((a, b) => b - a).map((k) => by[k] + ' × ' + mhz(k / 1000)).join(' + ') : '' },
      board: { bios: {}, system: { maker: clean(r.maker), model: clean(r.model) }, board: { model: clean(r.board) }, chassis: '', cpu: {}, slots: [] }, chips: [], gpu: [], mon: r.screen ? [{ name: '', res: r.screen, hz: r.hz }] : [], disks: r.disk ? [{ model: '', size: r.disk }] : [], net: [],
      os: { name: 'Android ' + clean(r.release), build: 'API ' + r.sdk, patch: clean(r.patch), arch: clean(r.abi), boot: r.boot }, ram: r.ram || 0 };
  }

  /* część BIOS-ów zamiast nazwy podaje kod producenta (JEDEC), np. 80CE00000000 */
  const RAM = { '80CE': 'Samsung', '80AD': 'SK hynix', '802C': 'Micron', '859B': 'Crucial', '0198': 'Kingston', '04CB': 'ADATA', '04CD': 'G.Skill', '029E': 'Corsair', '830B': 'Nanya', '014F': 'Transcend', '04EF': 'Team Group' };
  const ramMaker = (s) => { const m = /^(?:0x)?([0-9A-F]{4})(?:0{2,}|$)/i.exec(String(s || '').trim()); return (m && RAM[m[1].toUpperCase()]) || s; };
  /* „2 × 8 GB”; w laptopach BIOS potrafi zgłosić 8 gniazd, choć są 2, dlatego takiej liczby gniazd nie pokazujemy */
  const sticks = (l) => { const by = new Map(); for (const x of l) by.set(x.size, (by.get(x.size) || 0) + 1); return Array.from(by).sort((a, b) => b[0] - a[0]).map(([v, n]) => n + ' × ' + size(v)).join(' + '); };

  /* ---------- działy do pokazania: [{ id, title, cards:[{ title, vars, rows:[[klucz, wartość, znacznik?]] }] }]; klucze są tekstami do tłumaczenia ---------- */
  function sections(h, live, o) {
    live = live || {}; o = o || {}; const T = o.T || ((s) => s), date = o.date || ((x) => x);
    const out = [], c = h.cpu || {}, b = h.board || {}, card = (title, rows, vars) => ({ title, vars, rows: rows.filter((r) => r[1] !== '' && r[1] != null && r[1] !== 0) }), push = (id, title, cards) => { cards = cards.filter((x) => x.rows.length); if (cards.length) out.push({ id, title, cards }); };
    const ch = c.cache || {}, tot = (h.board.slots || []).filter((s) => s.size), mem = tot.reduce((a, s) => a + s.size, 0);
    push('cpu', 'Procesor', [
      card('Procesor', [['Nazwa', c.brand], ['Nazwa kodowa', c.code], ['Gniazdo', c.socket], ['Proces technologiczny', c.node], ['Rdzenie', c.cores ? c.cores + (c.P ? ' (' + c.P + ' P + ' + c.E + ' E)' : '') : ''], ['Rodzaje rdzeni', c.types], ['Wątki', c.threads], ['Rodzina / model / wersja', c.family ? hex(c.family) + ' / ' + hex(c.model, 2) + ' / ' + c.step : ''], ['Mikrokod', c.micro], ['Wirtualizacja', c.virt], ['Instrukcje', c.ins]]),
      card('Teraz', [['Zegar', live.clock ? mhz(live.clock) : '', 'clock'], ['Mnożnik', live.clock && c.bus ? '× ' + (live.clock / c.bus).toFixed(1) : '', 'mult'], ['Obciążenie', live.load, 'load'], ['Temperatura', live.temp, 'temp'], ['Moc', live.power, 'power'], ['Napięcie', live.volt, 'volt']]),
      card('Zegary', [['Zegar bazowy', mhz(c.base)], ['Zegar maksymalny', mhz(c.max)], ['Zegary rdzeni', c.clocks], ['Szyna', c.bus ? c.bus + ' MHz' : '']]),
      card('Pamięć podręczna', [['Poziom 1 – dane', ch['1d']], ['Poziom 1 – instrukcje', ch['1i']], ['Poziom 2', ch['2u'] || ch['2d']], ['Poziom 3', ch['3u']]])]);
    const s = b.system || {}, m = b.board || {}, bi = b.bios || {};
    push('board', 'Płyta główna', [
      card('Komputer', [['Producent', s.maker], ['Model', s.model], ['Rodzina', s.family && s.family !== s.model ? s.family : ''], ['Wersja', s.version], ['Rodzaj obudowy', b.chassis], ['Numer seryjny', s.serial, 'secret']]),
      card('Płyta główna', [['Producent', m.maker], ['Model', m.model], ['Wersja', m.version], ['Mikroukład', (h.chips || []).join('\n')]]),
      card('BIOS', [['Producent', bi.vendor], ['Wersja', bi.version], ['Data', bi.date], ['Wydanie', bi.rel]])]);
    push('mem', 'Pamięć', [
      card('Pamięć', [['Pojemność', size(mem || h.ram)], ['Dostępna dla systemu', mem && h.ram ? size(h.ram) : ''], ['Rodzaj', tot[0] && tot[0].type], ['Prędkość', tot[0] && tot[0].speed ? tot[0].speed + ' MT/s' : ''], ['Kości pamięci', sticks(tot)], ['Zajęte gniazda', tot.length && !(tot.some((x) => /SO-?DIMM/i.test(x.form)) && b.slots.length > 4) ? tot.length + ' / ' + b.slots.length : ''], ['Najwięcej, ile obsłuży płyta', b.maxMem && b.maxMem >= mem ? size(b.maxMem) : ''], ['Używana teraz', live.mem, 'mem']])]
      .concat(tot.map((x, i) => card('Moduł {n}', [['Pojemność', size(x.size)], ['Rodzaj', [x.type, x.form === 'Row of chips' ? T('wlutowana') : x.form].filter(Boolean).join(', ')], ['Producent', ramMaker(x.maker)], ['Symbol', x.part], ['Prędkość teraz', x.speed ? x.speed + ' MT/s' : ''], ['Prędkość maksymalna', x.max ? x.max + ' MT/s' : ''], ['Napięcie', x.volt ? (x.volt / 1000).toFixed(2) + ' V' : ''], ['Szerokość szyny', x.width ? x.width + ' bit' : ''], ['Gniazdo', [x.slot, x.bank].filter(Boolean).join(', ')], ['Korekcja błędów (ECC)', x.total && x.width ? T(x.total > x.width ? 'tak' : 'nie') : ''], ['Numer seryjny', x.serial, 'secret']], { n: i + 1 }))));
    push('gpu', 'Grafika', (h.gpu || []).map((g) => card(clean(g.name) || 'Grafika', [['Producent', clean(g.maker)], ['Pamięć grafiki', size(g.mem)], ['Sterownik', clean(g.driver)], ['Data sterownika', date(g.date)], ['Identyfikator', clean(g.pci)], ['Rozdzielczość', clean(g.res)], ['Odświeżanie obrazu', g.hz ? Math.round(g.hz) + ' Hz' : '']]))
      .concat((h.mon || []).map((g, i, a) => card(a.length > 1 ? 'Ekran {n}' : 'Ekran', [['Nazwa', clean(g.name)], ['Producent', clean(g.maker)], ['Rok produkcji', g.year], ['Przekątna', g.w && g.h ? (Math.sqrt(g.w * g.w + g.h * g.h) / 2.54).toFixed(1) + '″' : ''], ['Rozdzielczość', clean(g.res)], ['Odświeżanie obrazu', g.hz ? Math.round(g.hz) + ' Hz' : '']], { n: i + 1 }))));
    push('disk', 'Dyski i sieć', (h.disks || []).map((d, i) => card(clean(d.model) || 'Pamięć masowa', [['Pojemność', dsize(d.size)], ['Rodzaj', [d.bus, d.media].filter(Boolean).join(', ')], ['Oprogramowanie układowe', clean(d.fw)], ['Stan', d.ok === false ? T('wymaga uwagi') : d.ok ? T('dobry') : ''], ['Numer seryjny', clean(d.serial), 'secret']]))
      .concat([card('Karty sieciowe', (h.net || []).map((n) => [clean(n.name), n.speed && n.speed < 1e13 ? (n.speed >= 1e9 ? n.speed / 1e9 + ' Gb/s' : Math.round(n.speed / 1e6) + ' Mb/s') : T('niepołączona'), 'raw']))]));
    const w = h.os || {};
    push('os', 'System', [card('System', [['Nazwa', clean(w.name)], ['Wersja', clean(w.ver)], ['Kompilacja', clean(w.build)], ['Poprawki zabezpieczeń', w.patch], ['Architektura', w.arch], ['Zainstalowano', date(w.inst)], ['Uruchomiony', date(w.boot, true)], ['Bezpieczny rozruch', w.sb == null ? '' : T(w.sb ? 'włączony' : 'wyłączony')], ['Rozruch', w.uefi == null ? '' : w.uefi ? 'UEFI' : 'BIOS']])]);
    return out;
  }
  /* zwykły tekst do zapisania; numery seryjne są pomijane, bo raport zwykle trafia do kogoś innego */
  function report(secs, title, T) {
    const L = [title, new Date().toISOString().slice(0, 16).replace('T', ' '), ''];
    for (const s of secs) for (const c of s.cards) {
      L.push('== ' + T(s.title) + (T(c.title, c.vars) !== T(s.title) ? ' – ' + T(c.title, c.vars) : '') + ' ==');
      for (const r of c.rows) if (r[2] !== 'secret') L.push((r[2] === 'raw' ? r[0] : T(r[0])) + ': ' + String(r[1]).replace(/\n/g, ', '));
      L.push('');
    }
    return L.join('\r\n');
  }
  return { parseCpuid, parseSmbios, fromHex, fromWindows, fromLinux, fromAndroid, sections, report, codeName, clean, size, mhz };
});

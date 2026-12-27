const assert = require('assert');
const os = require('os');
const fsr = require('fs');
const net = require('net');
const path = require('path');
const M = require('../shared/core.js');
const I = require('../shared/i18n.js');
const createEngine = require('../desktop/engine.js');

const near = (a, b, e) => assert.ok(Math.abs(a - b) <= (e || 1e-6), a + ' != ' + b);

(async () => {
  /* ---- formatowanie ---- */
  assert.strictEqual(M.fmtValue('temp', 45.26), '45.3 °C');
  assert.strictEqual(M.fmtValue('temp', 100, { f: true }), '212.0 °F');
  assert.strictEqual(M.fmtValue('clock', 3600), '3.60 GHz'); assert.strictEqual(M.fmtValue('clock', 800), '800 MHz');
  assert.strictEqual(M.fmtValue('fan', 1203.4), '1203 RPM'); assert.strictEqual(M.fmtValue('load', 12.34), '12.3 %');
  assert.strictEqual(M.fmtValue('voltage', 1.0084), '1.008 V'); assert.strictEqual(M.fmtValue('smalldata', 2048), '2.00 GB');
  assert.strictEqual(M.fmtValue('temp', null), '–'); assert.strictEqual(M.fmtValue('temp', NaN), '–'); assert.strictEqual(M.fmtValue('temp', '5'), '–');
  assert.strictEqual(M.unit('temp', { f: true }), '°F'); assert.strictEqual(M.unit('fan'), 'RPM');
  near(M.cToF(0), 32); near(M.plain('temp', 100, true), 212); near(M.plain('load', 50, true), 50);

  /* ---- normalizacja wierszy ---- */
  const rows = [['/a', 'CPU', 'Cpu', 'Temperature'.toLowerCase(), 'Core', 50], ['/a', 'dup', 'Cpu', 'temp', 'dup', 1], ['/b', 'GPU', 'GpuNvidia', 'load', 'x', NaN], ['/c', 'x', 'Cpu', 'nieznany', 'x', 1],
    ['/d', 'x', 'Cpu', 'fan', 'x'], 'zly', null, ['/e', 'Płyta', 'Motherboard', 'fan', 'Wentylator\u0000 1', 900], ['/f', 'GPU', 'GpuAmd', 'power', 'Moc', 12.5], [' x'.repeat(100), 'a', 'b', 'temp', 'c', 1]];
  const n = M.normalizeRows(rows);
  assert.deepStrictEqual(n.map((s) => s.id).slice(0, 3), ['/a', '/e', '/f']);
  assert.strictEqual(n[1].hwType, 'board'); assert.strictEqual(n[2].hwType, 'gpu'); assert.ok(!/\u0000/.test(n[1].name));
  assert.ok(n[n.length - 1].id.length <= 160);
  assert.deepStrictEqual(M.normalizeRows('x'), []);
  const big = []; for (let i = 0; i < 2000; i++) big.push(['/s' + i, 'h', 'cpu', 'temp', 'n', 1]);
  assert.strictEqual(M.normalizeRows(big).length, M.MAX_SENSORS);

  /* ---- wiersz od pomocnika ---- */
  assert.strictEqual(M.parseHelperLine('nie json'), null);
  assert.strictEqual(M.parseHelperLine('{"v":2,"s":[]}'), null);
  assert.strictEqual(M.parseHelperLine('[1,2]'), null);
  const ph = M.parseHelperLine('{"v":1,"driver":true,"admin":false,"s":[["/x","Intel","Cpu","Temperature",\"Package\",55.5],["/y","Intel","Cpu","Bogus","x",1]]}');
  assert.ok(ph.driver && !ph.admin && ph.sensors.length === 1 && ph.sensors[0].value === 55.5 && ph.sensors[0].type === 'temp');

  /* ---- opis sprzętu ---- */
  const H = require('../shared/hw.js'), hw = H.fromWindows(require('./hw-sample.js'));
  assert.strictEqual(hw.cpu.code, 'Raptor Lake'); assert.strictEqual(hw.cpu.brand, '13th Gen Intel Core i5-1335U'); assert.strictEqual(hw.cpu.socket, 'BGA1744'); assert.strictEqual(hw.cpu.micro, '0x4128');
  assert.deepStrictEqual([hw.cpu.cores, hw.cpu.P, hw.cpu.E, hw.cpu.threads, hw.cpu.model, hw.cpu.step], [10, 2, 8, 12, 0xBA, 3]);
  assert.strictEqual(hw.cpu.cache['1d'], '2 × 48 KB (12-way) + 8 × 32 KB (8-way)'); assert.strictEqual(hw.cpu.cache['2u'], '2 × 1.25 MB (10-way) + 2 × 2 MB (16-way)'); assert.strictEqual(hw.cpu.cache['3u'], '12 MB (12-way)');
  assert.ok(/MMX, SSE, .*AVX2, AVX-VNNI, FMA3, SHA/.test(hw.cpu.ins) && hw.cpu.virt === 'VT-x');
  assert.strictEqual(hw.board.board.model, '8BDF'); assert.strictEqual(hw.board.bios.version, 'F.10'); assert.strictEqual(hw.board.chassis, 'Notebook');
  assert.strictEqual(hw.board.slots.length, 2); assert.strictEqual(hw.board.slots[1].type, 'LPDDR5'); assert.strictEqual(hw.board.slots[1].part, 'K3LKBKB0BM-MGCP'); assert.strictEqual(hw.board.slots[0].size, 8 * 1073741824); assert.strictEqual(hw.board.maxMem, 64 * 1073741824);
  const secs = H.sections(hw, { clock: 1200 }), rep = H.report(secs, 'x', (t) => t);
  assert.deepStrictEqual(secs.map((x) => x.id), ['cpu', 'board', 'mem', 'gpu', 'disk', 'os']); assert.ok(rep.includes('× 12.0') && !rep.includes('5CD0000XYZ') && !rep.includes('S6B5000000'));
  for (const bad of ['', 'zz', '0004', 'ff'.repeat(50), '11ff0000']) H.parseSmbios(H.fromHex(bad)); /* uszkodzone tablice nie wywracają programu */
  assert.ok(H.sections(H.fromWindows({}), {})); assert.strictEqual(H.parseCpuid([]), null);
  assert.ok(H.fromAndroid({ cpuinfo: 'CPU part : 0xd05\nCPU part : 0xd41\n', max: [1800000, 2400000], sdk: 34 }).cpu.types.includes('Cortex-A78'));
  /* kafelek baterii: naładowanie, nie zużycie */
  const bt = (name, value) => ({ id: name, hw: 'B', hwType: 'battery', type: 'level', name, value });
  assert.strictEqual(M.pickTiles([bt('Degradation Level', 11.2), bt('Charge Level', 49)]).find((x) => x.key === 'Bateria').sensor.value, 49);
  assert.ok(!M.pickTiles([bt('Degradation Level', 11.2)]).length);

  /* ---- historia ---- */
  const h = new M.History(5);
  const mk = (v) => [{ id: 't', hw: 'CPU', hwType: 'cpu', type: 'temp', name: 'Pkg', value: v }, { id: 'l', hw: 'CPU', hwType: 'cpu', type: 'load', name: 'Load', value: v * 2 }];
  for (let i = 1; i <= 7; i++) h.push(i * 1000, i === 4 ? mk(4).slice(0, 1) : mk(i)); // pętla bufora (5), w 4. próbce brak „l”
  let s = h.series('t');
  assert.deepStrictEqual(s.t, [3000, 4000, 5000, 6000, 7000]); assert.deepStrictEqual(s.v, [3, 4, 5, 6, 7]);
  s = h.series('l'); assert.ok(Number.isNaN(s.v[1]) && s.v[0] === 6 && s.v[4] === 14);
  assert.deepStrictEqual(h.series('t', 5000).t, [5000, 6000, 7000]);
  assert.deepStrictEqual(h.stats('t'), { min: 1, max: 7 }); assert.strictEqual(h.series('brak').t.length, 0);
  const csv = M.csv(h, ['t', 'l', 'brak'], 0, 0, false).split('\r\n');
  assert.strictEqual(csv[0], '"time_iso","CPU / Pkg [°C]","CPU / Load [%]"');
  assert.strictEqual(csv.length, 7); assert.ok(csv[1].endsWith('"3","6"')); assert.ok(csv[2].endsWith('"4",""'));
  const csvF = M.csv(h, ['t'], 0, 0, true).split('\r\n'); assert.ok(csvF[0].includes('°F') && csvF[1].endsWith('"37.4"'));
  const csvStep = M.csv(h, ['t'], 0, 2000, false).split('\r\n'); assert.strictEqual(csvStep.length, 1 + 3 + 1); // 3000,5000,7000
  h.clear(); assert.strictEqual(h.n, 0); assert.strictEqual(h.data.size, 0);
  const hh = new M.History(3); for (let i = 0; i < 700; i++) { const a = []; for (let j = 0; j < 3; j++) a.push({ id: 'i' + i + '_' + j, hw: 'h', hwType: 'cpu', type: 'temp', name: 'n', value: 1 }); hh.push(i, a); }
  assert.ok(hh.data.size <= M.MAX_SENSORS);

  /* ---- alarmy ---- */
  const T1 = (v, name, type) => ({ id: 'x/' + (name || 'T'), hw: 'CPU', hwType: 'cpu', type: type || 'temp', name: name || 'Package', value: v });
  const rules = [{ id: 'r1', target: 'temp', op: 'gt', value: 90, secs: 5, on: true }];
  const st = M.newAlertState();
  assert.strictEqual(M.evalRules(rules, [T1(95)], st, 0).length, 0);       // dopiero zaczyna się przekroczenie
  assert.strictEqual(M.evalRules(rules, [T1(95)], st, 4000).length, 0);
  let ev = M.evalRules(rules, [T1(95)], st, 5000); assert.strictEqual(ev.length, 1); assert.strictEqual(ev[0].kind, 'on');
  assert.strictEqual(M.evalRules(rules, [T1(96)], st, 6000).length, 0);      // nie powtarza
  assert.strictEqual(M.evalRules(rules, [T1(89)], st, 7000).length, 0);      // histereza: 89 > 88
  ev = M.evalRules(rules, [T1(87)], st, 8000); assert.strictEqual(ev.length, 1); assert.strictEqual(ev[0].kind, 'off');
  const st2 = M.newAlertState();                                              // krótki skok nie uruchamia alarmu
  M.evalRules(rules, [T1(95)], st2, 0); M.evalRules(rules, [T1(80)], st2, 2000); assert.strictEqual(M.evalRules(rules, [T1(95)], st2, 6000).length, 0);
  assert.strictEqual(M.evalRules(rules, [T1(150, 'Distance to TjMax')], M.newAlertState(), 99999).length, 0); // „odległość od TjMax” to nie temperatura
  assert.strictEqual(M.evalRules(rules, [T1(-127)], M.newAlertState(), 99999).length, 0);
  assert.strictEqual(M.evalRules([{ id: 'r', target: 'temp', op: 'gt', value: 90, secs: 0, on: false }], [T1(99)], M.newAlertState(), 0).length, 0);
  const lt = [{ id: 'b', target: 'id:bat', op: 'lt', value: 15, secs: 0, on: true }];
  const sb = { id: 'bat', hw: 'Bateria', hwType: 'battery', type: 'level', name: 'Poziom', value: 10 };
  const stb = M.newAlertState(); assert.strictEqual(M.evalRules(lt, [sb], stb, 0)[0].kind, 'on');
  assert.strictEqual(M.evalRules(lt, [Object.assign({}, sb, { value: 16 })], stb, 1)[0 ], undefined); // 16 < 17 – nadal w paśmie histerezy
  assert.strictEqual(M.evalRules(lt, [Object.assign({}, sb, { value: 18 })], stb, 2)[0].kind, 'off');
  assert.strictEqual(M.evalRules([{ id: 'z', target: 'id:nie', op: 'gt', value: 1, secs: 0, on: true }], [sb], M.newAlertState(), 0).length, 0);

  /* ---- odczyt Linuksa na atrapie systemu plików ---- */
  const tree = {
    '/proc/stat': 'cpu  100 0 100 800 0 0 0 0\ncpu0 50 0 50 400 0 0 0 0\ncpu1 50 0 50 400 0 0 0 0\nintr 1\n',
    '/proc/meminfo': 'MemTotal:       16000000 kB\nMemFree:  1000000 kB\nMemAvailable:    4000000 kB\nSwapTotal: 2000000 kB\nSwapFree: 1500000 kB\n',
    '/sys/class/hwmon/hwmon0/name': 'coretemp\n', '/sys/class/hwmon/hwmon0/temp1_input': '45000\n', '/sys/class/hwmon/hwmon0/temp1_label': 'Package id 0\n',
    '/sys/class/hwmon/hwmon0/temp2_input': '43000\n', '/sys/class/hwmon/hwmon0/temp2_label': 'Core 0\n',
    '/sys/class/hwmon/hwmon1/name': 'nct6798\n', '/sys/class/hwmon/hwmon1/fan1_input': '1200\n', '/sys/class/hwmon/hwmon1/in0_input': '1008\n', '/sys/class/hwmon/hwmon1/power1_input': '15000000\n',
    '/sys/class/hwmon/hwmon2/name': 'nvme\n', '/sys/class/hwmon/hwmon2/temp1_input': '38850\n', '/sys/class/hwmon/hwmon2/temp1_label': 'Composite\n',
    '/sys/class/hwmon/hwmon3/name': 'nvme\n', '/sys/class/hwmon/hwmon3/temp1_input': '-274000\n',
    '/sys/class/thermal/thermal_zone0/type': 'acpitz\n', '/sys/class/thermal/thermal_zone0/temp': '27800\n',
    '/sys/class/thermal/thermal_zone1/type': 'x86_pkg_temp\n', '/sys/class/thermal/thermal_zone1/temp': '45000\n',
    '/sys/class/power_supply/BAT0/type': 'Battery\n', '/sys/class/power_supply/BAT0/capacity': '80\n', '/sys/class/power_supply/BAT0/voltage_now': '12000000\n',
    '/sys/class/power_supply/BAT0/current_now': '1500000\n', '/sys/class/power_supply/BAT0/temp': '310\n', '/sys/class/power_supply/BAT0/energy_full': '40000000\n', '/sys/class/power_supply/BAT0/energy_full_design': '50000000\n',
    '/sys/class/power_supply/AC/type': 'Mains\n',
    '/sys/devices/system/cpu/cpu0/cpufreq/scaling_cur_freq': '2400000\n', '/sys/devices/system/cpu/cpu1/cpufreq/scaling_cur_freq': '3600000\n', '/sys/devices/system/cpu/cpufreq/x': '1',
  };
  const mkfs = (t) => ({
    readFileSync: (p) => { if (p in t) return t[p]; const e = new Error('ENOENT'); e.code = 'ENOENT'; throw e; },
    readdirSync: (d) => { const set = new Set(); for (const k of Object.keys(t)) if (k.startsWith(d + '/')) set.add(k.slice(d.length + 1).split('/')[0]); if (!set.size) throw new Error('ENOENT'); return Array.from(set); },
    existsSync: () => false, statfsSync: () => ({ blocks: 1000, bsize: 4096, bavail: 250 }),
  });
  const fsx = (t) => { const f = mkfs(t); return { read: (p) => { try { return f.readFileSync(p); } catch (e) { return null; } }, list: (d) => { try { return f.readdirSync(d); } catch (e) { return []; } }, statfs: () => ({ total: 100, free: 25 }) }; };
  const lst = {};
  let a = M.readLinux(fsx(tree), lst);
  assert.ok(!a.some((x) => x.id === 'cpu/load/total'));                       // pierwszy odczyt: brak poprzedniej próbki
  const tree2 = Object.assign({}, tree, { '/proc/stat': 'cpu  200 0 200 900 0 0 0 0\ncpu0 100 0 100 450 0 0 0 0\ncpu1 100 0 100 450 0 0 0 0\n' });
  a = M.readLinux(fsx(tree2), lst);
  const by = (id) => a.find((x) => x.id === id);
  near(by('cpu/load/total').value, 66.6667, 0.01); near(by('cpu/load/cpu0').value, 66.6667, 0.01);
  assert.strictEqual(by('hwmon/hwmon0/temp1_input').value, 45); assert.strictEqual(by('hwmon/hwmon0/temp1_input').name, 'Package id 0'); assert.strictEqual(by('hwmon/hwmon0/temp1_input').hwType, 'cpu');
  assert.strictEqual(by('hwmon/hwmon1/fan1_input').value, 1200); near(by('hwmon/hwmon1/in0_input').value, 1.008); near(by('hwmon/hwmon1/power1_input').value, 15);
  assert.strictEqual(by('hwmon/hwmon2/temp1_input').hwType, 'storage'); near(by('hwmon/hwmon2/temp1_input').value, 38.85);
  assert.ok(!by('hwmon/hwmon3/temp1_input'));                                    // wartość spoza zakresu odrzucona
  assert.strictEqual(by('hwmon/hwmon3/temp1_input'), undefined);
  assert.strictEqual(by('hwmon/hwmon2/temp1_input').hw, 'nvme'); assert.ok(a.some((x) => x.hw === 'nvme #2') === false);
  assert.ok(by('thermal/thermal_zone0') && !by('thermal/thermal_zone1'));
  assert.strictEqual(by('bat/BAT0/cap').value, 80); near(by('bat/BAT0/v').value, 12); near(by('bat/BAT0/a').value, 1.5); near(by('bat/BAT0/t').value, 31); near(by('bat/BAT0/health').value, 80);
  assert.ok(!a.some((x) => x.id.indexOf('AC') >= 0));
  near(by('cpu/clock/cpu0').value, 2400); near(by('cpu/clock/cpu1').value, 3600);
  near(by('mem/load').value, 75); near(by('mem/used').value, 12000000 * 1024 / 1073741824); near(by('mem/swap').value, 25);
  near(by('disk/root').value, 75);
  assert.ok(a.every((x) => M.UNITS.hasOwnProperty(x.type) && typeof x.value === 'number' && isFinite(x.value)));
  assert.strictEqual(new Set(a.map((x) => x.id)).size, a.length);                 // identyfikatory są unikalne
  assert.deepStrictEqual(M.readLinux(Object.assign(fsx({}), { statfs: () => null }), {}), []);                           // pusty system nie rzuca wyjątku

  /* ---- kafelki ---- */
  const tiles = M.pickTiles(a).map((t) => t.key + '=' + t.sensor.name);
  assert.ok(tiles.includes('CPU=Package id 0') && tiles.includes('Obciążenie CPU=Procesor – razem') && tiles.includes('Pamięć=Pamięć') && tiles.includes('Bateria=Poziom naładowania'));
  assert.ok(M.pickTiles([]).length === 0);
  const lhm = [['/vm/l', 'Virtual Memory', 'Memory', 'Load', 'Memory', 24.5], ['/tm/l', 'Total Memory', 'Memory', 'Load', 'Memory', 37], ['/c/t', 'AMD EPYC', 'Cpu', 'Temperature', 'Core (Tctl/Tdie)', 0],
    ['/c/d', 'AMD EPYC', 'Cpu', 'Temperature', 'Core Max Distance to TjMax', 40], ['/c/l', 'AMD EPYC', 'Cpu', 'Load', 'CPU Total', 58.3], ['/c/c', 'AMD EPYC', 'Cpu', 'Load', 'CPU Core #1', 50]];
  const lhmTiles = M.pickTiles(M.normalizeRows(lhm)).map((t) => t.key + '=' + t.sensor.value);
  assert.deepStrictEqual(lhmTiles, ['Obciążenie CPU=58.3', 'Pamięć=37']);                // zerowa i „odległość od TjMax” nie są temperaturą procesora

  /* ---- nvidia-smi ---- */
  const nv = M.parseNvidiaSmi('NVIDIA GeForce RTX 3060, 61, 17, 1024, 12288, 45.20, 35\n\nbłędny wiersz\n');
  assert.strictEqual(nv.length, 6); assert.strictEqual(nv[0].value, 61); assert.strictEqual(nv[0].hwType, 'gpu'); assert.strictEqual(nv[4].type, 'power');
  assert.strictEqual(M.parseNvidiaSmi('GPU, [N/A], [N/A], 10, 20, [N/A], [N/A]').length, 2);

  /* ---- silnik: Linux ---- */
  let calls = 0;
  const execFile = (cmd, args, o, cb) => { calls++; assert.strictEqual(cmd, 'nvidia-smi'); assert.ok(!o.shell); setImmediate(() => cb(null, 'RTX, 50, 10, 100, 200, 30, 20')); };
  let cpus = [{ times: { user: 100, nice: 0, sys: 100, idle: 800, irq: 0 } }];
  const eng = createEngine({ core: M, fs: Object.assign(mkfs(tree), {}), os: { cpus: () => cpus, totalmem: () => 8e9, freemem: () => 2e9 }, path, net, execFile, spawn: null, platform: 'linux', helperPath: '', tmpdir: os.tmpdir() });
  let snap = eng.read(); assert.strictEqual(snap.mode, 'linux'); assert.ok(snap.sensors.length > 10);
  assert.strictEqual(eng.read().t, snap.t);                                       // krótki cache
  await new Promise((r) => setTimeout(r, 30));
  assert.ok(calls >= 1);
  eng._state.t = 0; snap = eng.read(); assert.ok(snap.sensors.some((x) => x.hw === 'RTX'));
  await eng.start({}); eng.stop();

  /* ---- silnik: tryb podstawowy (Windows bez pomocnika) ---- */
  const engB = createEngine({ core: M, fs: { existsSync: () => false }, os: { cpus: () => cpus, totalmem: () => 8e9, freemem: () => 2e9 }, path, net, execFile: null, spawn: null, platform: 'win32', helperPath: 'x.exe', tmpdir: os.tmpdir() });
  let sn = await engB.start({ elevate: true }); assert.strictEqual(sn.status, 'nohelper'); assert.strictEqual(sn.mode, 'basic');
  cpus = [{ times: { user: 200, nice: 0, sys: 200, idle: 900, irq: 0 } }]; engB._state.t = 0; sn = engB.read();
  near(sn.sensors.find((x) => x.id === 'cpu/load/total').value, 66.6667, 0.01); near(sn.sensors.find((x) => x.id === 'mem/load').value, 75);
  engB.stop();

  /* ---- uprawnienia: domyślnie brak podwyższenia, stary zapis nie jest zgodą ---- */
  assert.strictEqual(M.adminOnStart(undefined), false);
  assert.strictEqual(M.adminOnStart({ elevate: true }), false);
  assert.strictEqual(M.adminOnStart({ adminOnStart: 'true' }), false);
  assert.strictEqual(M.adminOnStart({ adminOnStart: false }), false);
  assert.strictEqual(M.adminOnStart({ adminOnStart: true }), true);
  const pipeAddress = (dir, nm) => process.platform === 'win32' ? '\\\\.\\pipe\\' + nm : path.join(dir, nm + '.sock');
  const optDir = fsr.mkdtempSync(path.join(os.tmpdir(), 'mon-optin-'));
  try {
    for (const [options, expected] of [[undefined, false], [{}, false], [{ elevate: 'true' }, false], [{ elevate: false }, false]]) {
      const flags = [];
      const safe = createEngine({ core: M, fs: { existsSync: () => true }, os: { cpus: () => cpus, totalmem: () => 1, freemem: () => 1 }, path, net, execFile: null, spawn: null, platform: 'win32', helperPath: 'PakerSensors.exe', tmpdir: optDir, addrFor: (nm) => pipeAddress(optDir, nm), launch: async (name, elevated) => { flags.push(elevated); return { ok: false, why: 'test only' }; } });
      try { await safe.start(options); assert.deepStrictEqual(flags, [expected]); } finally { safe.stop(); }
    }
  } finally { fsr.rmSync(optDir, { recursive: true, force: true }); }

  /* ---- silnik: pomocnik przez rzeczywisty potok Windows lub gniazdo uniksowe ---- */
  const dir = fsr.mkdtempSync(path.join(os.tmpdir(), 'mon-'));
  const sock = (nm) => pipeAddress(dir, nm);
  const line = (v, extra) => JSON.stringify({ v: 1, driver: true, admin: true, s: [['/cpu/t', 'Intel', 'Cpu', 'Temperature', 'Package', v]].concat(extra || []) }) + '\n';
  let client = null, launches = [], connectedName = null;
  const launch = async (name, elevate) => {
    launches.push(elevate);
    if (elevate && launches.length === 1) return { ok: false, why: 'denied' };  // użytkownik odmówił UAC → próba bez uprawnień
    connectedName = name;
    client = net.connect(sock(name)); client.on('error', () => {}); await new Promise((r) => client.once('connect', r));
    client.write('śmieci bez json\n{"v":1,"s":"zle"}\n'); client.write(line(55.5));
    return { ok: true };
  };
  const engW = createEngine({ core: M, fs: { existsSync: () => true }, os: { cpus: () => [{ times: { user: 1, nice: 0, sys: 1, idle: 1, irq: 0 } }], totalmem: () => 1, freemem: () => 1 }, path, net, execFile: null, spawn: null, platform: 'win32', helperPath: 'PakerSensors.exe', tmpdir: dir, addrFor: sock, launch });
  sn = await engW.start({ elevate: true });
  assert.deepStrictEqual(launches, [true, false]);
  await new Promise((r) => setTimeout(r, 100));
  sn = engW.read();
  assert.strictEqual(sn.mode, 'helper'); assert.strictEqual(sn.sensors.length, 1); assert.strictEqual(sn.sensors[0].value, 55.5); assert.ok(sn.driver && sn.admin);
  assert.ok(connectedName);
  const c2 = net.connect(sock(connectedName)); c2.on('error', () => {}); await new Promise((r) => c2.once('connect', r));
  c2.write(line(99)); await new Promise((r) => setTimeout(r, 80));            // drugie połączenie jest odrzucane
  assert.strictEqual(engW.read().sensors[0].value, 55.5);
  client.write(line(61.5, [['/fan', 'Płyta', 'Motherboard', 'Fan', 'Fan #1', 900]])); await new Promise((r) => setTimeout(r, 80));
  sn = engW.read(); assert.strictEqual(sn.sensors[0].value, 61.5); assert.strictEqual(sn.sensors.length, 2);
  client.write(Buffer.alloc(5 * 1024 * 1024, 97)); // zbyt długi wiersz: połączenie jest zamykane
  for (let i = 0; i < 100 && engW.info().mode === 'helper'; i++) await new Promise((r) => setTimeout(r, 50));
  assert.notStrictEqual(engW.info().mode, 'helper');
  engW.stop(); c2.destroy(); if (client) client.destroy();
  if (process.platform !== 'win32') assert.ok(fsr.readdirSync(dir).filter((f) => f.endsWith('.sock')).length === 0);
  fsr.rmSync(dir, { recursive: true, force: true });

  /* ---- nazwa potoku w launcherze ---- */
  /* ---- tłumaczenia: każdy klucz użyty w aplikacji istnieje we wszystkich językach ---- */
  const src = fsr.readFileSync(path.join(__dirname, '../shared/app.js'), 'utf8');
  const keys = new Set(); src.replace(/\bT\('((?:[^'\\]|\\.)*)'/g, (m, k) => { keys.add(k.replace(/\\'/g, "'")); return m; });
  const common = ['Język', 'Zamknij', 'Usuń', 'Program z rodziny Paker'];
  for (const k of keys) { if (k === 'CPU') continue; assert.ok(I.D[k], 'brak tłumaczenia: ' + k); assert.strictEqual(I.D[k].length, 13); assert.ok(I.D[k].every((x) => x && x.trim()), k); }
  for (const k of common) assert.ok(I.D[k]);
  for (const c of I.CODES) { const t = I.translator(c); assert.ok(t('Alarm: {s} – {v}', { s: 'A', v: 'B' }).indexOf('A') >= 0); }
  console.log('OK monitor');
})().catch((e) => { console.error(e); process.exit(1); });

'use strict';
/* Silnik odczytu czujników (komputer). Linux: /sys i /proc, opcjonalnie nvidia-smi.
   Windows: pomocnik PakerSensors.exe (LibreHardwareMonitorLib) połączony nazwanym potokiem; bez pomocnika – tryb podstawowy (CPU, RAM).
   Zależności są wstrzykiwane, żeby dało się to przetestować bez Electrona. */
const crypto = require('crypto');

module.exports = function createEngine(deps) {
  const { core, fs, os, path, net, execFile, spawn, platform, helperPath, tmpdir } = deps;
  const win = platform === 'win32';
  const S = { mode: 'none', status: 'idle', driver: false, admin: false, t: 0, sensors: [], helper: false, hw: null };
  let server = null, conn = null, child = null, timer = null, pipeName = '', sockPath = '';
  let linuxState = {}, osPrev = null, nv = { sensors: [], at: 0, off: false, busy: false };

  const fsx = {
    read: (p) => { try { return fs.readFileSync(p, 'utf8'); } catch (e) { return null; } },
    list: (p) => { try { return fs.readdirSync(p); } catch (e) { return []; } },
    statfs: (p) => { try { const s = fs.statfsSync(p); return { total: s.blocks * s.bsize, free: s.bavail * s.bsize }; } catch (e) { return null; } },
  };

  function basic() {
    const r = core.cpuFromOs(osPrev, os.cpus()); osPrev = r.cur;
    return r.sensors.concat(core.memFromOs(os.totalmem(), os.freemem()));
  }

  function pollNvidia() {
    if (nv.off || nv.busy || Date.now() - nv.at < 3000 || !execFile) return;
    nv.busy = true; nv.at = Date.now();
    try {
      execFile('nvidia-smi', ['--query-gpu=name,temperature.gpu,utilization.gpu,memory.used,memory.total,power.draw,fan.speed', '--format=csv,noheader,nounits'],
        { timeout: 2500, windowsHide: true, shell: false }, (err, out) => {
          nv.busy = false;
          if (err) { if (err.code === 'ENOENT') nv.off = true; nv.sensors = []; return; }
          nv.sensors = core.parseNvidiaSmi(String(out).slice(0, 8192));
        });
    } catch (e) { nv.busy = false; nv.off = true; }
  }

  function read() {
    const now = Date.now();
    if (S.status === 'starting' && S.startAt && now - S.startAt > 45000) S.status = 'timeout';
    if (now - S.t < 600 && S.sensors.length) return snapshot();
    if (!win && platform === 'linux') {
      pollNvidia();
      S.sensors = core.readLinux(fsx, linuxState).concat(nv.sensors);
      S.mode = 'linux'; S.status = 'running'; S.t = now;
    } else if (win) {
      if (S.mode !== 'helper' || now - S.t > 5000) { S.sensors = basic(); S.mode = 'basic'; S.t = now; }
    } else { S.sensors = basic(); S.mode = 'basic'; S.status = 'running'; S.t = now; }
    return snapshot();
  }
  function snapshot() { return { mode: S.mode, status: S.status, driver: S.driver, admin: S.admin, helper: S.helper, t: S.t, sensors: S.sensors }; }

  /* ---------- Windows: pomocnik ---------- */
  function onData(sock) {
    if (conn) { sock.destroy(); return; }
    conn = sock; let buf = '';
    sock.setEncoding('utf8');
    sock.on('data', (d) => {
      buf += d;
      if (buf.length > 4 * 1024 * 1024) { sock.destroy(); return; }
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i); buf = buf.slice(i + 1);
        if (line.startsWith('{"v":1,"i":')) { try { S.hw = Object.assign({ kind: 'windows' }, JSON.parse(line).i); } catch (e) { /* uszkodzony wiersz */ } continue; }
        const p = core.parseHelperLine(line);
        if (p) { S.sensors = p.sensors; S.driver = p.driver; S.admin = p.admin; S.mode = 'helper'; S.status = 'running'; S.t = Date.now(); }
      }
    });
    const bye = () => { if (conn === sock) { conn = null; if (S.mode === 'helper') { S.mode = 'basic'; S.status = 'stopped'; } } };
    sock.on('close', bye); sock.on('error', bye);
  }

  function defaultLaunch(name, elevate) {
    return new Promise((resolve) => {
      if (!/^paker-monitor-[0-9a-f]{16,64}$/.test(name)) return resolve({ ok: false, why: 'name' });
      const args = ['--pipe', name, '--parent', String(process.pid)];
      if (elevate) {
        const lit = (s) => "'" + String(s).replace(/'/g, "''") + "'";
        const cmd = "Start-Process -FilePath " + lit(helperPath) + " -ArgumentList @(" + args.map(lit).join(',') + ") -Verb RunAs -WindowStyle Hidden";
        let p;
        try { p = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-Command', cmd], { windowsHide: true, shell: false, stdio: 'ignore' }); }
        catch (e) { return resolve({ ok: false, why: 'spawn' }); }
        p.on('error', () => resolve({ ok: false, why: 'spawn' }));
        p.on('close', (code) => resolve(code === 0 ? { ok: true } : { ok: false, why: 'denied' }));
      } else {
        try { child = spawn(helperPath, args, { windowsHide: true, shell: false, stdio: 'ignore' }); } catch (e) { return resolve({ ok: false, why: 'spawn' }); }
        child.on('error', () => resolve({ ok: false, why: 'spawn' }));
        resolve({ ok: true });
      }
    });
  }

  async function startHelper(elevate) {
    const launch = deps.launch || defaultLaunch;
    pipeName = 'paker-monitor-' + crypto.randomBytes(12).toString('hex');
    const addr = deps.addrFor ? (sockPath = deps.addrFor(pipeName)) : win ? '\\\\.\\pipe\\' + pipeName : (sockPath = path.join(tmpdir, pipeName + '.sock'));
    server = net.createServer(onData);
    await new Promise((res, rej) => { server.once('error', rej); server.listen(addr, res); });
    S.status = 'starting'; S.startAt = Date.now();
    let r = await launch(pipeName, !!elevate);
    if (!r.ok && elevate) { S.status = r.why === 'denied' ? 'denied' : 'starting'; r = await launch(pipeName, false); }
    if (!r.ok) { S.status = 'failed'; return false; }
    return true;
  }

  async function start(opts) {
    opts = opts || {};
    if (!win) { read(); return snapshot(); }
    if (server) return snapshot();
    const exists = !!(helperPath && fs.existsSync(helperPath));
    S.helper = exists;
    if (!exists) { S.status = 'nohelper'; read(); return snapshot(); }
    try { await startHelper(opts.elevate !== false); } catch (e) { S.status = 'failed'; }
    return snapshot();
  }

  function stop() {
    try { if (conn) conn.destroy(); } catch (e) { /* zamknięte */ }
    try { if (server) server.close(); } catch (e) { /* zamknięte */ }
    try { if (child) child.kill(); } catch (e) { /* zakończony */ }
    try { if (sockPath) fs.unlinkSync(sockPath); } catch (e) { /* brak */ }
    conn = null; server = null; child = null; sockPath = '';
    if (timer) clearTimeout(timer);
  }

  /* opis sprzętu: Windows – surowe dane pomocnika, Linux – gotowy opis z /proc i /sys, inaczej podstawy z Node */
  function hardware() {
    if (S.hw) return S.hw;
    const c = os.cpus() || [], boot = os.uptime ? new Date(Date.now() - os.uptime() * 1000).toISOString() : '';
    const base = { cpu: c[0] ? c[0].model : '', threads: c.length, release: os.release ? os.release() : '', arch: os.arch ? os.arch() : '', boot };
    if (!win && platform === 'linux' && deps.hwlib) return (S.hw = { kind: 'ready', data: deps.hwlib.fromLinux(fsx, base) });
    return { kind: 'basic', wait: win && (S.status === 'starting' || S.status === 'running'), cpuName: base.cpu, mhz: c[0] ? c[0].speed : 0, threads: c.length, ram: os.totalmem ? os.totalmem() : 0, os: { name: platform === 'win32' ? 'Windows' : platform, build: base.release, arch: base.arch, boot } };
  }

  return { start, stop, read, info: snapshot, hardware, _state: S };
};

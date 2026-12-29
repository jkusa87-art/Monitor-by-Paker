/* 32-bitowy pomocnik czujników łączy się przez nazwany potok i przysyła odczyty oraz opis sprzętu. Użycie: node tests/win7-czujniki.cjs <PakerSensors.exe> */
const net = require('net'), { spawn } = require('child_process'), crypto = require('crypto');
const name = 'paker-monitor-' + crypto.randomBytes(12).toString('hex'); let buf = '', sensors = 0, info = false, last = '';
const fail = (m) => { console.error(m, { sensors, info }, last); process.exit(1); };
setTimeout(() => fail('Za długo'), 90000);
net.createServer((s) => { console.log('połączony po', Date.now() - t0, 'ms'); s.setEncoding('utf8'); s.on('error', () => {}); s.on('data', (d) => {
  buf += d; for (let i; (i = buf.indexOf('\n')) >= 0;) { const o = JSON.parse(buf.slice(0, i)); buf = buf.slice(i + 1); if (o.i) info = !!o.i && Array.isArray(o.i.cpuid) && o.i.cpuid.length > 3 && !!o.i.cpuName; else sensors = Math.max(sensors, o.s.length); }
  if (sensors && info) { console.log('Pomocnik 32-bitowy: OK, czujników ' + sensors); p.kill(); process.exit(0); }
}); }).listen('\\\\.\\pipe\\' + name);
const t0 = Date.now(), p = spawn(process.argv[2], ['--pipe', name, '--parent', String(process.pid)], { windowsHide: true });
p.stdout.on('data', (d) => { last += d; }); p.stderr.on('data', (d) => { last += d; }); p.on('error', (e) => fail(e)); p.on('exit', (c) => setTimeout(() => fail('Pomocnik zakończył się kodem ' + c), 500));

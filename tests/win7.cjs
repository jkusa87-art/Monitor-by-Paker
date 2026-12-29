/* Wydanie dla starszych Windows: prawdziwy program na Electronie 22 (32 bity w Windows) pokazuje odczyty, a w Windows łączy się z 32-bitowym pomocnikiem czujników.
   Uruchamianie: cd desktop && <electron 22> ../tests/win7.cjs */
const { app, BrowserWindow } = require('electron'), assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'paker7-')));
process.on('unhandledRejection', (e) => { console.error(e); process.exit(1); });
setTimeout(() => { console.error('Za długo'); process.exit(1); }, 150000);
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), errs = [];
app.on('web-contents-created', (_e, wc) => { wc.on('console-message', (e, l, m) => { if (l > 2 && !/net::|Failed to load resource|ResizeObserver loop/.test(m)) errs.push(m); }); wc.on('preload-error', (e, p, x) => errs.push('preload: ' + x)); });
require('../desktop/main.js');
(async () => {
  assert.equal(parseInt(process.versions.electron, 10), 22); if (process.platform === 'win32') assert.equal(process.arch, 'ia32');
  await app.whenReady(); let w; for (let i = 0; i < 60 && !((w = BrowserWindow.getAllWindows()[0]) && !w.webContents.isLoading()); i++) await wait(300); await wait(1500);
  const js = (c) => w.webContents.executeJavaScript(c, true), until = async (c, what, n = 80) => { for (let i = 0; i < n; i++) { if (await js(c)) return; await wait(500); } throw new Error(what); };
  await until("window.paker.monRead().then((r) => !!r && r.sensors.length > 1)", 'brak odczytów', 30);
  if (process.platform === 'win32') {
    await until("window.paker.monRead().then((r) => r.mode === 'helper')", 'brak połączenia z pomocnikiem czujników', 120).catch(async (e) => { const r = await js('window.paker.monRead()'); console.error(r.mode, r.status, r.helper, r.admin); throw e; });
    await until("window.paker.monHw().then((h) => h.kind === 'windows')", 'brak opisu sprzętu', 60);
  }
  const r = await js('window.paker.monRead()'); console.log(r.mode, r.sensors.length);
  assert.equal(await js("document.querySelector('#sDrv').hidden"), true, 'sterownika PawnIO nie proponujemy');
  assert(await js("(document.querySelector('main') || document.body).innerText.length > 200"), 'okno ma pokazywać odczyty');
  if (process.env.OBRAZ) fs.writeFileSync(process.env.OBRAZ, (await w.webContents.capturePage()).toPNG());
  assert.deepEqual(errs, []); console.log('Wydanie dla starszych Windows: OK'); app.exit(0);
})().catch((e) => { console.error(e, errs); process.exit(1); });

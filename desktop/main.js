const { app, BrowserWindow, ipcMain, Menu, shell, dialog, session } = require('electron');
require('./menu-pol.js'); // Wklej pod prawym przyciskiem
const path = require('path');
const saveDir = require('./paker-folder')('Monitor', 'Monitor'); // Pulpit/Paker/<nazwa>, do zmiany w ustawieniach
const fs = require('fs');
const crypto = require('crypto');
const { pathToFileURL } = require('url');
const B = require('./app/core.js');
const createEngine = require('./engine.js');
const os = require('os');
const net = require('net');
const { execFile, spawn } = require('child_process');
const APP_URL = pathToFileURL(path.join(__dirname, 'app', 'index.html')).href;
let win = null;
const trusted = e => win && !win.isDestroyed() && e.sender === win.webContents && e.senderFrame === win.webContents.mainFrame && e.senderFrame.url === APP_URL;
const trustedWC = wc => win && !win.isDestroyed() && wc === win.webContents && wc.getURL() === APP_URL;

/* Pliki wybrane przez użytkownika w oknach dialogowych dostają krótkotrwały żeton; zapis „w to samo miejsce”
   jest możliwy wyłącznie dla żetonów, które wydał program (strona nigdy nie podaje ścieżki). */
const tokens = new Map();
function grant(p) { const t = crypto.randomBytes(12).toString('hex'); tokens.set(t, p); if (tokens.size > 200) tokens.delete(tokens.keys().next().value); return t; }
const BAD_EXT = /\.(exe|bat|cmd|com|msi|scr|ps1|vbs|lnk|dll|reg|jar|pif|hta|cpl)$/i;
const okName = n => typeof n === 'string' && n.length > 0 && n.length <= 100 && !/[\\/:*?"<>|\u0000-\u001f]/.test(n) && !/^[. ]|[. ]$/.test(n) && /\.[A-Za-z0-9]{1,8}$/.test(n) && !BAD_EXT.test(n);
function decodeB64(data, max) {
  if (typeof data !== 'string' || data.length > max * 1.4 + 8) return null;
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(data)) return null;
  const bytes = Buffer.from(data, 'base64');
  return bytes.length <= max ? bytes : null;
}
const MAX_SAVE = 64 * 1024 * 1024;

/* tytuł okna w języku systemu (14 języków, inaczej angielski) – strona i tak ustawia go po wybraniu języka */
function appTitle() {
  try { const I = require(path.join(__dirname, 'app', 'i18n.js')); return I.APP_NAMES[I.pick('', [app.getLocale()])]; }
  catch { return 'Monitor by Paker'; }
}

function createWindow() {
  win = new BrowserWindow({
    width: 1180, height: 780, minWidth: 700, minHeight: 520, backgroundColor: '#0f1420',
    title: appTitle(), icon: path.join(__dirname, 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  win.loadFile(path.join(__dirname, 'app', 'index.html'));
  win.webContents.setWindowOpenHandler(({ url }) => { try { const u = new URL(url); if (['http:', 'https:'].includes(u.protocol) && u.hostname && !u.username && !u.password) shell.openExternal(u.href).catch(() => {}); } catch (e) { /* zły adres */ } return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (url !== APP_URL) e.preventDefault(); });
}

Menu.setApplicationMenu(null);
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });

  /* open({ filters:[{name,extensions}], multi, maxMB }) -> [{ name, token, data }] */
  ipcMain.handle('open', async (e, o) => {
    if (!trusted(e)) return [];
    o = o && typeof o === 'object' ? o : {};
    const filters = (Array.isArray(o.filters) ? o.filters : []).slice(0, 8).map(f => ({ name: String(f && f.name || '').slice(0, 60), extensions: (Array.isArray(f && f.extensions) ? f.extensions : []).filter(x => typeof x === 'string' && /^[A-Za-z0-9*]{1,10}$/.test(x)).slice(0, 40) })).filter(f => f.extensions.length);
    const max = Math.min(Math.max(+o.maxMB || 20, 1), 400) * 1024 * 1024;
    const r = await dialog.showOpenDialog(win, { properties: ['openFile'].concat(o.multi ? ['multiSelections'] : []), filters });
    if (r.canceled) return [];
    const out = [];
    for (const p of r.filePaths.slice(0, 50)) {
      try {
        const st = await fs.promises.stat(p);
        if (!st.isFile() || st.size > max) { out.push({ name: path.basename(p), tooBig: true }); continue; }
        out.push({ name: path.basename(p), token: grant(p), data: (await fs.promises.readFile(p)).toString('base64') });
      } catch (err) { out.push({ name: path.basename(p), error: true }); }
    }
    return out;
  });

  ipcMain.handle('saveAs', async (e, name, data) => {
    if (!trusted(e) || !okName(name)) return null;
    const bytes = decodeB64(data, MAX_SAVE); if (!bytes) return null;
    const ext = path.extname(name).slice(1);
    const r = await dialog.showSaveDialog(win, { defaultPath: path.join(saveDir(), name), filters: [{ name: ext.toUpperCase(), extensions: [ext] }, { name: '*', extensions: ['*'] }] });
    if (r.canceled || !r.filePath || BAD_EXT.test(r.filePath)) return null;
    await fs.promises.writeFile(r.filePath, bytes);
    return { token: grant(r.filePath), name: path.basename(r.filePath) };
  });

  ipcMain.handle('write', async (e, token, data) => {
    if (!trusted(e) || typeof token !== 'string' || !tokens.has(token)) return null;
    const bytes = decodeB64(data, MAX_SAVE); if (!bytes) return null;
    const p = tokens.get(token);
    await fs.promises.writeFile(p, bytes);
    return { name: path.basename(p) };
  });

  /* ===================== czujniki ===================== */
  const helperPath = app.isPackaged ? path.join(process.resourcesPath, 'helper', 'PakerSensors.exe') : path.join(__dirname, 'helper-bin', 'PakerSensors.exe');
  const engine = createEngine({ core: B, hwlib: require('./app/hw.js'), fs, os, path, net, execFile, spawn, platform: process.platform, helperPath, tmpdir: os.tmpdir() });
  let wwin = null;
  const monTrusted = (e) => {
    const w = [win, wwin].find((x) => x && !x.isDestroyed() && x.webContents === e.sender);
    return !!w && e.senderFrame === e.sender.mainFrame && String(e.senderFrame.url).split('#')[0] === APP_URL;
  };
  const slim = (s) => ({ mode: s.mode, status: s.status, driver: s.driver, admin: s.admin, helper: s.helper, t: s.t, sensors: s.sensors });
  ipcMain.handle('monStart', async (e, o) => { if (!monTrusted(e)) return null; return slim(await engine.start({ elevate: !!o && o.elevate === true })); });
  ipcMain.handle('monRead', (e) => (monTrusted(e) ? slim(engine.read()) : null));
  ipcMain.handle('monHw', (e) => (monTrusted(e) ? engine.hardware() : null));
  /* PawnIO: podpisany sterownik, bez którego Windows nie poda temperatur, napięć i mocy procesora. Instalację (z oficjalnego
     repozytorium winget) uruchamia sam użytkownik; widzi ją w osobnym oknie i zatwierdza w pytaniu systemu. */
  ipcMain.handle('monDriver', (e) => {
    if (!monTrusted(e) || process.platform !== 'win32') return false;
    return new Promise((done) => {
      execFile('where.exe', ['winget'], { windowsHide: true, timeout: 8000 }, (err) => {
        if (err) { shell.openExternal('https://pawnio.eu/').catch(() => {}); return done('web'); }
        try { spawn('cmd.exe', ['/d', '/c', 'start', 'PawnIO', '/wait', 'winget', 'install', '--id', 'namazso.PawnIO', '-e', '--source', 'winget'], { shell: false, stdio: 'ignore', windowsHide: true }).on('error', () => done(false)).on('close', () => done('done')); }
        catch (x) { done(false); }
      });
    });
  });
  ipcMain.handle('monRestart', (e) => { if (!monTrusted(e)) return false; try { engine.stop(); } catch (x) { /* zamykanie */ } app.relaunch(); app.quit(); return true; });
  ipcMain.handle('monNotify', (e, title, body) => {
    if (!monTrusted(e) || typeof title !== 'string' || typeof body !== 'string' || title.length > 100 || body.length > 300) return false;
    try { const { Notification } = require('electron'); if (Notification.isSupported()) { new Notification({ title, body, icon: path.join(__dirname, 'icon.png') }).show(); return true; } } catch (x) { /* bez powiadomień */ }
    return false;
  });
  ipcMain.handle('monWidget', (e, act) => {
    if (!monTrusted(e)) return false;
    if (act === 'close') { if (wwin && !wwin.isDestroyed()) wwin.close(); return false; }
    if (act === 'open' && !(wwin && !wwin.isDestroyed())) {
      wwin = new BrowserWindow({
        width: 280, height: 240, minWidth: 200, minHeight: 120, frame: false, alwaysOnTop: true, backgroundColor: '#0f1420', skipTaskbar: false,
        title: appTitle(), icon: path.join(__dirname, 'icon.png'),
        webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true },
      });
      wwin.loadFile(path.join(__dirname, 'app', 'index.html'), { hash: 'widget' });
      wwin.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
      wwin.webContents.on('will-navigate', (ev) => ev.preventDefault());
      wwin.on('closed', () => { wwin = null; });
      if (win && !win.isDestroyed()) win.once('closed', () => { if (wwin && !wwin.isDestroyed()) wwin.destroy(); });
    }
    return !!(wwin && !wwin.isDestroyed());
  });
  app.on('before-quit', () => { try { engine.stop(); } catch (x) { /* zamykanie */ } });

  app.whenReady().then(() => {
    session.defaultSession.setPermissionRequestHandler((wc, permission, cb, details) => { cb(false) });
    session.defaultSession.setPermissionCheckHandler((wc, permission, origin, details) => { return false; });
    createWindow();
  });
  app.on('window-all-closed', () => app.quit());
}

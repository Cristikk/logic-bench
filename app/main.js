// The desktop window around index.html. The game itself needs no internet.
const { app, BrowserWindow, Menu, screen, session, shell } = require('electron');
const fs = require('fs');
const path = require('path');

const placeFile = () => path.join(app.getPath('userData'), 'window.json');
let win = null;

// Opens where it was closed last time, as long as that is still on a screen.
function lastPlace() {
  const area = screen.getPrimaryDisplay().workAreaSize;
  const first = { width: Math.min(1500, area.width), height: Math.min(960, area.height) };
  try {
    const p = JSON.parse(fs.readFileSync(placeFile(), 'utf8'));
    const seen = screen.getAllDisplays().some(({ workArea: a }) =>
      p.x < a.x + a.width - 80 && p.x + p.width > a.x + 80 && p.y >= a.y - 10 && p.y < a.y + a.height - 80);
    if (seen && p.width >= 380 && p.height >= 560) return p;
  } catch (e) { /* first start, or an unreadable file */ }
  return first;
}

function openWindow() {
  const p = lastPlace();
  win = new BrowserWindow({
    x: p.x, y: p.y, width: p.width, height: p.height,
    minWidth: 380, minHeight: 560,
    title: 'Logic bench', backgroundColor: '#0e0e0c',
    icon: path.join(__dirname, 'icon.png'),
    show: false,
    webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, spellcheck: false }
  });
  if (p.maximized) win.maximize();
  win.once('ready-to-show', () => win.show());
  win.on('close', () => {
    try { fs.writeFileSync(placeFile(), JSON.stringify({ ...win.getNormalBounds(), maximized: win.isMaximized() })); } catch (e) { /* not worth stopping for */ }
  });
  win.on('closed', () => { win = null; });

  const page = win.webContents;
  page.setWindowOpenHandler(({ url }) => { if (url.startsWith('https://')) shell.openExternal(url); return { action: 'deny' }; });
  page.on('will-navigate', e => e.preventDefault());
  page.on('before-input-event', (e, k) => {
    if (k.type !== 'keyDown') return;
    const zoom = step => { page.setZoomLevel(step === 0 ? 0 : Math.max(-3, Math.min(4, page.getZoomLevel() + step))); e.preventDefault(); };
    if (k.key === 'F11') { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); }
    else if ((k.control || k.meta) && (k.key === '+' || k.key === '=')) zoom(0.5);
    else if ((k.control || k.meta) && k.key === '-') zoom(-0.5);
    else if ((k.control || k.meta) && k.key === '0') zoom(0);
  });
  win.loadFile(path.join(__dirname, '..', 'index.html'));
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.whenReady().then(() => {
    Menu.setApplicationMenu(null); // so Ctrl+Z reaches the plate
    session.defaultSession.setSpellCheckerEnabled(false); // or it fetches a dictionary at every first start
    session.defaultSession.setSpellCheckerLanguages([]);
    session.defaultSession.setPermissionRequestHandler((w, p, answer) => answer(p === 'clipboard-sanitized-write')); // only for Copy the code
    openWindow();
  });
  app.on('window-all-closed', () => app.quit());
}

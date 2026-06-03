const { app, BrowserWindow, ipcMain, shell, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { exec } = require('child_process');

// ── INLINE PRELOAD ─────────────────────────────────────────────
const preloadCode = `
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('api', {
  minimize:    ()     => ipcRenderer.send('window-minimize'),
  maximize:    ()     => ipcRenderer.send('window-maximize'),
  close:       ()     => ipcRenderer.send('window-close'),
  loadData:    ()     => ipcRenderer.invoke('load-data'),
  saveData:    (data) => ipcRenderer.invoke('save-data', data),
  openPath:    (p)    => ipcRenderer.invoke('open-path', p),
  pickPath:    ()     => ipcRenderer.invoke('pick-path'),
  runCommand:  (cmd)  => ipcRenderer.invoke('run-command', cmd),
  toggleHabit: (id)   => ipcRenderer.invoke('toggle-habit', id),
  addHabit:    (n, e) => ipcRenderer.invoke('add-habit', { name: n, emoji: e }),
  deleteHabit: (id)   => ipcRenderer.invoke('delete-habit', id),
});
`;
const preloadPath = path.join(os.tmpdir(), 'hackerprod-preload.js');
fs.writeFileSync(preloadPath, preloadCode, 'utf8');

// ── DATA ────────────────────────────────────────────────────────
const dataPath = path.join(app.getPath('userData'), 'hackerprod-data.json');

function defaultData() {
  return {
    tasks: [], notes: [],
    pomodoro: { sessions: 0, totalMinutes: 0, sessionsToday: 0, lastDate: '' },
    launchItems: [], habits: [],
    settings: { theme: 'dark', fontSize: 12, sound: true }
  };
}

function loadData() {
  try {
    if (fs.existsSync(dataPath)) {
      const saved = JSON.parse(fs.readFileSync(dataPath, 'utf8'));
      const def = defaultData();
      return {
        tasks:       Array.isArray(saved.tasks)       ? saved.tasks       : def.tasks,
        notes:       Array.isArray(saved.notes)       ? saved.notes       : def.notes,
        launchItems: Array.isArray(saved.launchItems) ? saved.launchItems : def.launchItems,
        habits:      Array.isArray(saved.habits)      ? saved.habits      : def.habits,
        pomodoro:    { ...def.pomodoro, ...(saved.pomodoro || {}) },
        settings:    { ...def.settings, ...(saved.settings || {}) }
      };
    }
  } catch (e) {
    console.error('[HackerProd] Load failed:', e.message);
  }
  return defaultData();
}

function saveData(data) {
  try {
    const tmp = dataPath + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
    fs.renameSync(tmp, dataPath);
  } catch (e) {
    console.error('[HackerProd] Save failed:', e.message);
  }
}

// ── WINDOW ──────────────────────────────────────────────────────
function createWindow() {
  // Remember window size
  const savedBounds = (() => {
    try {
      const b = path.join(app.getPath('userData'), 'window-bounds.json');
      if (fs.existsSync(b)) return JSON.parse(fs.readFileSync(b, 'utf8'));
    } catch (e) {}
    return { width: 1280, height: 800 };
  })();

  const win = new BrowserWindow({
    ...savedBounds,
    minWidth: 900, minHeight: 600,
    frame: false, backgroundColor: '#1a1208',
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
    },
    icon: path.join(__dirname, 'assets', 'icon.png'),
    titleBarStyle: 'hidden',
  });

  win.loadFile(path.join(__dirname, 'src', 'index.html'));

  // Save window size on close
  win.on('close', () => {
    try {
      const b = win.getBounds();
      fs.writeFileSync(
        path.join(app.getPath('userData'), 'window-bounds.json'),
        JSON.stringify({ x: b.x, y: b.y, width: b.width, height: b.height })
      );
    } catch (e) {}
  });

  // Window controls
  ipcMain.on('window-minimize', () => win.minimize());
  ipcMain.on('window-maximize', () => win.isMaximized() ? win.unmaximize() : win.maximize());
  ipcMain.on('window-close',    () => win.close());

  // Data
  ipcMain.handle('load-data',  () => loadData());
  ipcMain.handle('save-data',  (_, data) => { saveData(data); return true; });

  // Habit handlers
  ipcMain.handle('toggle-habit', (_, id) => {
    const data = loadData();
    const today = new Date().toDateString();
    data.habits = data.habits.map(h => {
      if (h.id !== id) return h;
      const logs = { ...h.logs };
      if (logs[today]) delete logs[today]; else logs[today] = true;
      let streak = 0, d = new Date(); d.setHours(0,0,0,0);
      while (logs[d.toDateString()]) { streak++; d.setDate(d.getDate() - 1); }
      return { ...h, logs, streak };
    });
    saveData(data);
    return data.habits;
  });

  ipcMain.handle('add-habit', (_, { name, emoji }) => {
    const data = loadData();
    data.habits.push({ id: Date.now(), name: name.trim(), emoji: emoji || '⭐', logs: {}, streak: 0, created: new Date().toISOString() });
    saveData(data);
    return data.habits;
  });

  ipcMain.handle('delete-habit', (_, id) => {
    const data = loadData();
    data.habits = data.habits.filter(h => h.id !== id);
    saveData(data);
    return data.habits;
  });

  // File / path
  ipcMain.handle('open-path', async (_, filePath) => {
    try { await shell.openPath(filePath); return { ok: true }; }
    catch (e) { return { ok: false, error: e.message }; }
  });

  ipcMain.handle('pick-path', async () => {
    const result = await dialog.showOpenDialog(win, { properties: ['openFile', 'openDirectory'] });
    return result.canceled || !result.filePaths.length ? null : result.filePaths[0];
  });

  // Run terminal command
  ipcMain.handle('run-command', async (_, cmd) => {
    return new Promise(resolve => {
      exec(cmd, { timeout: 10000 }, (err, stdout, stderr) => {
        if (err) resolve({ ok: false, error: err.message });
        else resolve({ ok: true, output: stdout });
      });
    });
  });

  // App badge (pending tasks count)
  ipcMain.handle('set-badge', (_, count) => {
    if (process.platform === 'linux' || process.platform === 'darwin') {
      app.setBadgeCount && app.setBadgeCount(count);
    }
    return true;
  });

  // DevTools
  win.webContents.on('before-input-event', (_, input) => {
    if (input.control && input.shift && input.key === 'I') win.webContents.openDevTools();
  });
}

app.whenReady().then(createWindow);
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });

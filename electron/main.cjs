const { app, BrowserWindow, ipcMain, shell } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

let mainWindow = null;
let serverHandle = null;

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
}

function getIconPath() {
  if (process.platform === 'win32') {
    return path.join(__dirname, 'assets', 'icon.ico');
  }
  return path.join(__dirname, 'assets', 'icon.png');
}

async function createDesktopWindow() {
  const isDev = process.env.TEMPO_ELECTRON_DEV === '1';
  process.env.TEMPO_DESKTOP = '1';
  process.env.TEMPO_EMBEDDED = '1';

  const defaultDataDir = app.isPackaged
    ? path.join(app.getPath('userData'), 'tempo-data')
    : path.resolve(process.cwd(), 'data');

  let targetUrl = 'http://127.0.0.1:3000';

  if (isDev) {
    // In dev mode, connect to the running Vite/Express server on port 3000 or start it
    try {
      const res = await fetch('http://127.0.0.1:3000/api/health');
      if (!res.ok) throw new Error('Not ready');
    } catch {
      const serverMod = await import(
        pathToFileURL(path.resolve(__dirname, '..', 'dist', 'server.mjs')).href
      );
      serverHandle = await serverMod.startServer({
        port: 0,
        host: '127.0.0.1',
        dataDir: defaultDataDir,
        forceStatic: true,
      });
      targetUrl = `http://127.0.0.1:${serverHandle.port}`;
    }
  } else {
    const serverEntry = path.resolve(__dirname, '..', 'dist', 'server.mjs');
    const serverMod = await import(pathToFileURL(serverEntry).href);
    serverHandle = await serverMod.startServer({
      port: 0,
      host: '127.0.0.1',
      dataDir: defaultDataDir,
      forceStatic: true,
    });
    targetUrl = `http://127.0.0.1:${serverHandle.port}`;
  }

  mainWindow = new BrowserWindow({
    width: 1380,
    height: 860,
    minWidth: 980,
    minHeight: 640,
    title: 'Tempo',
    icon: getIconPath(),
    backgroundColor: '#090D16',
    frame: false,
    titleBarStyle: 'hidden',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://') || url.startsWith('http://')) {
      shell.openExternal(url).catch(() => {});
    }
    return { action: 'deny' };
  });

  mainWindow.on('maximize', () => {
    mainWindow?.webContents.send('window:maximized-change', true);
  });

  mainWindow.on('unmaximize', () => {
    mainWindow?.webContents.send('window:maximized-change', false);
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
  });

  await mainWindow.loadURL(targetUrl);
}

ipcMain.handle('window:minimize', () => {
  mainWindow?.minimize();
});

ipcMain.handle('window:toggle-maximize', () => {
  if (!mainWindow) return false;
  if (mainWindow.isMaximized()) {
    mainWindow.unmaximize();
    return false;
  }
  mainWindow.maximize();
  return true;
});

ipcMain.handle('window:close', () => {
  mainWindow?.close();
});

ipcMain.handle('window:is-maximized', () => {
  return mainWindow ? mainWindow.isMaximized() : false;
});

app.on('second-instance', () => {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  }
});

app.whenReady().then(() => {
  createDesktopWindow().catch((err) => {
    console.error('Failed to initialize Tempo window:', err);
    app.quit();
  });
});

app.on('window-all-closed', () => {
  if (serverHandle?.server) {
    serverHandle.server.close();
  }
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

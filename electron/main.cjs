const { app, BrowserWindow, dialog, ipcMain, shell } = require('electron');
const path = require('node:path');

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
  process.env.TEMPO_DESKTOP = '1';
  process.env.TEMPO_EMBEDDED = '1';

  const defaultDataDir = app.isPackaged
    ? path.join(app.getPath('userData'), 'tempo-data')
    : path.resolve(process.cwd(), 'data');

  const distDir = path.resolve(__dirname, '..', 'dist');
  const serverEntry = path.join(distDir, 'server.cjs');
  const serverMod = require(serverEntry);

  serverHandle = await serverMod.startServer({
    port: 0,
    host: '127.0.0.1',
    dataDir: defaultDataDir,
    distDir,
    forceStatic: true,
  });

  const targetUrl = `http://127.0.0.1:${serverHandle.port}`;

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
    },
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://') || url.startsWith('http://')) {
      shell.openExternal(url).catch(() => {});
    }
    return { action: 'deny' };
  });

  mainWindow.webContents.on(
    'did-fail-load',
    (_event, errorCode, errorDescription, validatedURL) => {
      dialog.showErrorBox(
        'Tempo Failed to Load',
        `Could not load ${validatedURL}\n\nError (${errorCode}): ${errorDescription}`
      );
    }
  );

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
  if (mainWindow && !mainWindow.isVisible()) {
    mainWindow.show();
  }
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
    dialog.showErrorBox(
      'Tempo Startup Error',
      err instanceof Error ? err.stack || err.message : String(err)
    );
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

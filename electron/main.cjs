const { app, BrowserWindow, dialog, ipcMain, shell } = require('electron');
const path = require('node:path');

let autoUpdater = null;
try {
  ({ autoUpdater } = require('electron-updater'));
} catch {
  autoUpdater = null;
}

let mainWindow = null;
let serverHandle = null;
let updaterTimer = null;
let isClosingWithBackup = false;
let isQuittingAfterBackup = false;
let reopenAfterBackup = false;

function restoreWindowVisibility() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (typeof mainWindow.setSkipTaskbar === 'function') {
    mainWindow.setSkipTaskbar(false);
  }
  if (process.platform === 'darwin' && app.dock) {
    app.dock.show();
  }
  if (mainWindow.isMinimized()) {
    mainWindow.restore();
  }
  mainWindow.show();
  mainWindow.focus();
}

async function shutdownAllSystems() {
  if (updaterTimer) {
    clearInterval(updaterTimer);
    updaterTimer = null;
  }
  if (serverHandle?.server) {
    await new Promise((resolve) => {
      let finished = false;
      const finish = () => {
        if (finished) return;
        finished = true;
        resolve();
      };
      const fallbackTimer = setTimeout(finish, 1500);
      try {
        if (typeof serverHandle.server.closeAllConnections === 'function') {
          serverHandle.server.closeAllConnections();
        }
        serverHandle.server.close(() => {
          clearTimeout(fallbackTimer);
          finish();
        });
      } catch {
        clearTimeout(fallbackTimer);
        finish();
      }
    });
    serverHandle = null;
  }
  isQuittingAfterBackup = true;
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.destroy();
    mainWindow = null;
  }
  app.quit();
}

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

function setupAutoUpdater() {
  if (!autoUpdater || !app.isPackaged) {
    return;
  }

  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.allowPrerelease = false;

  let isChecking = false;
  let isDownloading = false;
  let hasDownloadedUpdate = false;

  const runCheck = () => {
    if (isChecking || isDownloading || hasDownloadedUpdate) return;
    isChecking = true;
    autoUpdater
      .checkForUpdates()
      .catch(() => {})
      .finally(() => {
        isChecking = false;
      });
  };

  autoUpdater.on('update-available', () => {
    isDownloading = true;
  });

  autoUpdater.on('update-not-available', () => {
    isDownloading = false;
  });

  autoUpdater.on('update-downloaded', (info) => {
    isChecking = false;
    isDownloading = false;
    hasDownloadedUpdate = true;
    if (updaterTimer) {
      clearInterval(updaterTimer);
      updaterTimer = null;
    }
    mainWindow?.webContents.send('update:downloaded', {
      version: info?.version || '',
    });
  });

  autoUpdater.on('error', (err) => {
    isChecking = false;
    isDownloading = false;
    console.warn('Auto-update check skipped:', err?.message || err);
  });

  setTimeout(runCheck, 4000);

  if (updaterTimer) {
    clearInterval(updaterTimer);
  }
  updaterTimer = setInterval(runCheck, 2 * 60 * 1000);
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

  mainWindow.on('close', (event) => {
    if (isQuittingAfterBackup) return;
    event.preventDefault();
    if (isClosingWithBackup) return;

    isClosingWithBackup = true;
    reopenAfterBackup = false;

    // 1. Close interface immediately
    if (typeof mainWindow.setSkipTaskbar === 'function') {
      mainWindow.setSkipTaskbar(true);
    }
    if (process.platform === 'darwin' && app.dock) {
      app.dock.hide();
    }
    mainWindow.hide();

    // 2. Run close backup in background, then shut down or reopen on error
    const backupPromise = serverHandle?.runCloseBackup
      ? serverHandle.runCloseBackup()
      : Promise.resolve();

    backupPromise
      .then(async () => {
        if (reopenAfterBackup) {
          isClosingWithBackup = false;
          reopenAfterBackup = false;
          restoreWindowVisibility();
          return;
        }
        await shutdownAllSystems();
      })
      .catch(async (err) => {
        isClosingWithBackup = false;
        reopenAfterBackup = false;
        restoreWindowVisibility();
        const detail = err instanceof Error ? err.message : String(err);
        if (mainWindow && !mainWindow.isDestroyed()) {
          await dialog
            .showMessageBox(mainWindow, {
              type: 'error',
              title: 'Backup Failed',
              message: 'Tempo reopened because the automatic backup on close failed.',
              detail,
              buttons: ['OK'],
            })
            .catch(() => {});
        }
      });
  });

  mainWindow.on('maximize', () => {
    mainWindow?.webContents.send('window:maximized-change', true);
  });

  mainWindow.on('unmaximize', () => {
    mainWindow?.webContents.send('window:maximized-change', false);
  });

  mainWindow.once('ready-to-show', () => {
    if (!mainWindow) return;
    mainWindow.maximize();
    mainWindow.show();
  });

  await mainWindow.loadURL(targetUrl);
  if (mainWindow && !mainWindow.isVisible()) {
    mainWindow.maximize();
    mainWindow.show();
  }

  setupAutoUpdater();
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

ipcMain.handle('app:get-version', () => {
  return app.getVersion();
});

ipcMain.handle('update:restart-and-install', () => {
  if (autoUpdater && app.isPackaged) {
    autoUpdater.quitAndInstall(false, true);
  }
});

app.on('second-instance', () => {
  if (isClosingWithBackup) {
    reopenAfterBackup = true;
    return;
  }
  restoreWindowVisibility();
});

app.on('before-quit', (event) => {
  if (mainWindow && !mainWindow.isDestroyed() && !isQuittingAfterBackup) {
    event.preventDefault();
    mainWindow.close();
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
  if (isClosingWithBackup && !isQuittingAfterBackup) {
    return;
  }
  if (serverHandle?.server) {
    try {
      serverHandle.server.closeAllConnections?.();
      serverHandle.server.close();
    } catch {
      // ignore close errors
    }
    serverHandle = null;
  }
  if (process.platform !== 'darwin' || isQuittingAfterBackup) {
    app.quit();
  }
});

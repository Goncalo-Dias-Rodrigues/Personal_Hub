import dotenv from 'dotenv';
import express from 'express';
import type { Request, Response } from 'express';
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  createBackupRouter,
  resolveBackupRoot,
  runFullBackupWithTrigger,
} from './modules/backup/index.ts';
import { LocalCalendarStore, createCalendarRouter } from './modules/calendar/index.ts';
import { createExperimentsRouter } from './modules/experiments/index.ts';
import { createMusicRouter } from './modules/music/index.ts';
import { LocalSettingsStore, createSettingsRouter } from './modules/settings/index.ts';
import { LocalSheetsStore, createSheetsRouter } from './modules/sheets/index.ts';
import { createTasksRouter } from './modules/tasks/index.ts';
import { LocalWritingStore, createWritingRouter } from './modules/writing/index.ts';

dotenv.config();

export interface ServerOptions {
  port?: number;
  host?: string;
  dataDir?: string;
  distDir?: string;
  forceStatic?: boolean;
}

function resolveDistDir(explicitDistDir?: string): string {
  if (explicitDistDir) {
    return path.resolve(explicitDistDir);
  }
  if (typeof __dirname !== 'undefined') {
    const dirName = path.basename(__dirname);
    if (dirName === 'dist') return __dirname;
    if (dirName === 'server') return path.resolve(__dirname, '..', 'dist');
    return path.join(__dirname, 'dist');
  }
  const currentDir = path.dirname(fileURLToPath(import.meta.url));
  const dirName = path.basename(currentDir);
  if (dirName === 'dist') return currentDir;
  if (dirName === 'server') return path.resolve(currentDir, '..', 'dist');
  return path.join(currentDir, 'dist');
}

export async function startServer(options: ServerOptions = {}): Promise<{
  app: express.Express;
  server: http.Server;
  port: number;
  dataFilePath: string;
  runCloseBackup: () => Promise<void>;
}> {
  const app = express();
  const store = new LocalCalendarStore(options.dataDir);
  const settingsStore = new LocalSettingsStore(options.dataDir);
  const writingStore = new LocalWritingStore(options.dataDir);
  const sheetsStore = new LocalSheetsStore(options.dataDir);

  await Promise.all([
    store.ensureInitialized(),
    settingsStore.ensureInitialized(),
  ]);

  const jsonStandard = express.json({ limit: '2mb' });
  const jsonWriting = express.json({ limit: '6mb' });
  const jsonCoverUpload = express.json({ limit: '10mb' });
  const jsonSheetsImport = express.json({ limit: '15mb' });
  const jsonBundleImport = express.json({ limit: '50mb' });

  app.use((req, res, next) => {
    if (req.path === '/api/music/albums/cover' && req.method === 'POST') {
      jsonCoverUpload(req, res, next);
    } else if (req.path === '/api/import' && req.method === 'POST') {
      jsonBundleImport(req, res, next);
    } else if (req.path.startsWith('/api/sheets/import') && req.method === 'POST') {
      jsonSheetsImport(req, res, next);
    } else if (req.path.startsWith('/api/writing')) {
      jsonWriting(req, res, next);
    } else {
      jsonStandard(req, res, next);
    }
  });

  // Mount domain module routers under /api
  app.use('/api', createSettingsRouter(settingsStore));
  app.use('/api', createCalendarRouter({ store, settingsStore, resolveBackupRoot }));
  app.use('/api', createTasksRouter(store));
  app.use('/api', createMusicRouter(store));
  app.use('/api', createExperimentsRouter(store));
  app.use('/api', createWritingRouter(writingStore));
  app.use('/api', createSheetsRouter(sheetsStore));
  app.use('/api', createBackupRouter({ store, settingsStore, writingStore, sheetsStore }));

  const distDir = resolveDistDir(options.distDir);

  let useStatic = Boolean(options.forceStatic || process.env.NODE_ENV === 'production');
  if (useStatic && !options.forceStatic) {
    try {
      await fs.access(path.join(distDir, 'index.html'));
    } catch {
      useStatic = false;
    }
  }

  if (useStatic) {
    await fs.access(path.join(distDir, 'index.html'));
    app.use(express.static(distDir));
    app.use('/src/assets', express.static(path.join(distDir, 'src', 'assets')));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const targetPort = options.port ?? (Number(process.env.PORT) || 3000);
  const targetHost = options.host ?? '0.0.0.0';

  const server = await new Promise<http.Server>((resolve, reject) => {
    const srv = app.listen(targetPort, targetHost, () => resolve(srv));
    srv.on('error', reject);
  });

  const addr = server.address();
  const actualPort = typeof addr === 'object' && addr ? addr.port : targetPort;

  return {
    app,
    server,
    port: actualPort,
    dataFilePath: store.getDataFilePath(),
    runCloseBackup: async () => {
      const settings = await settingsStore.read();
      if (!settings.autoBackupOnClose) return;
      await runFullBackupWithTrigger(
        { store, settingsStore, writingStore, sheetsStore },
        'on-close'
      );
    },
  };
}

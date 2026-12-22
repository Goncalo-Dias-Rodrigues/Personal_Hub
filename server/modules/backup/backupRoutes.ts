import { Router } from 'express';
import type { Request, Response } from 'express';
import {
  buildPortableFullBundle,
  listBackupSnapshots,
  readAndRestoreSnapshotAssets,
} from './backupService.ts';
import {
  type BackupModuleDeps,
  applyCalendarAndAssetImport,
  mergeOrReplaceSheetsStore,
  mergeOrReplaceWritingStore,
  runFullBackupWithTrigger,
} from './importService.ts';

export function createBackupRouter(deps: BackupModuleDeps): Router {
  const { store, settingsStore, writingStore, sheetsStore } = deps;
  const router = Router();

  router.get('/backups', async (_req: Request, res: Response) => {
    try {
      const settings = await settingsStore.read();
      const state = await listBackupSnapshots(store.getDataDir(), settings);
      res.json(state);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to list local backups',
      });
    }
  });

  router.post('/backups/run', async (req: Request, res: Response) => {
    try {
      const rawTrigger =
        req.query?.trigger === 'on-close' || req.body?.trigger === 'on-close'
          ? 'on-close'
          : 'manual';
      if (rawTrigger === 'on-close') {
        const settings = await settingsStore.read();
        if (!settings.autoBackupOnClose) {
          const state = await listBackupSnapshots(store.getDataDir(), settings);
          res.json({ skipped: true, backupsState: state });
          return;
        }
      }
      const outcome = await runFullBackupWithTrigger(deps, rawTrigger);
      res.status(201).json(outcome);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to create full backup',
      });
    }
  });

  router.post('/backups/restore', async (req: Request, res: Response) => {
    try {
      const backupId = typeof req.body?.backupId === 'string' ? req.body.backupId : '';
      if (!backupId.trim()) {
        res.status(400).json({ error: 'Backup ID is required' });
        return;
      }
      const mode = req.body?.mode === 'merge' ? 'merge' : 'replace';
      const [currentStore, currentSettings] = await Promise.all([
        store.read(),
        settingsStore.read(),
      ]);
      const restored = await readAndRestoreSnapshotAssets({
        dataDir: store.getDataDir(),
        settings: currentSettings,
        backupId,
        fallbackMusicVaultPath: currentStore.musicVaultPath,
        restoreMusicVault: req.body?.restoreMusicVault !== false,
        mode,
      });

      const imported = await applyCalendarAndAssetImport(
        { store, settingsStore },
        restored.calendarPayload as Record<string, unknown>,
        mode,
        {
          skipAssetRestore: true,
          settingsPatch:
            req.body?.restoreSettings !== false ? restored.settingsPayload : undefined,
        }
      );

      if (restored.writingPayload) {
        await mergeOrReplaceWritingStore(writingStore, restored.writingPayload, mode);
      }
      if (restored.sheetsPayload) {
        await mergeOrReplaceSheetsStore(sheetsStore, restored.sheetsPayload, mode);
      }

      res.json({
        ...imported,
        restoredPhotoCount: restored.restoredPhotoCount,
        restoredMdCount: restored.restoredMdCount,
      });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Failed to restore backup snapshot',
      });
    }
  });

  router.get('/backups/export-bundle', async (_req: Request, res: Response) => {
    try {
      const [calendarData, settingsData, writingData, sheetsData] = await Promise.all([
        store.read(),
        settingsStore.read(),
        writingStore.read(),
        sheetsStore.read(),
      ]);
      const bundle = await buildPortableFullBundle(
        store.getDataDir(),
        calendarData,
        settingsData,
        writingData,
        sheetsData
      );
      const dateStr = new Date().toISOString().slice(0, 10);
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="tempo-full-backup-${dateStr}.json"`
      );
      res.send(JSON.stringify(bundle, null, 2));
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to build portable full backup',
      });
    }
  });

  router.post('/import', async (req: Request, res: Response) => {
    try {
      const mode = req.body?.mode === 'replace' ? 'replace' : 'merge';
      const payload =
        req.body && typeof req.body === 'object'
          ? (req.body as Record<string, unknown>)
          : {};
      const result = await applyCalendarAndAssetImport(
        { store, settingsStore },
        payload,
        mode
      );
      if (payload.writingStore && typeof payload.writingStore === 'object') {
        await mergeOrReplaceWritingStore(writingStore, payload.writingStore, mode);
      }
      if (payload.sheetsStore && typeof payload.sheetsStore === 'object') {
        await mergeOrReplaceSheetsStore(sheetsStore, payload.sheetsStore, mode);
      }
      res.json(result);
    } catch {
      res.status(400).json({ error: 'Invalid calendar backup file' });
    }
  });

  return router;
}

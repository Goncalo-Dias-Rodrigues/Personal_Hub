import { Router } from 'express';
import type { Request, Response } from 'express';
import type { LocalSettingsStore } from './settingsStore.ts';

export function createSettingsRouter(settingsStore: LocalSettingsStore): Router {
  const router = Router();

  router.get('/settings', async (_req: Request, res: Response) => {
    try {
      const settings = await settingsStore.read();
      res.json({
        settings,
        settingsFilePath: settingsStore.getSettingsFilePath(),
      });
    } catch {
      res.status(500).json({ error: 'Failed to read settings file' });
    }
  });

  router.put('/settings', async (req: Request, res: Response) => {
    try {
      const settings = await settingsStore.update(req.body);
      res.json({
        settings,
        settingsFilePath: settingsStore.getSettingsFilePath(),
      });
    } catch {
      res.status(400).json({ error: 'Failed to update settings file' });
    }
  });

  return router;
}

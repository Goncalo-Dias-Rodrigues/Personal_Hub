import { Router } from 'express';
import type { Request, Response } from 'express';
import type {
  EnergyImpact,
  PactCheckIn,
  PactCheckInStatus,
} from '../../../src/shared/types/index.ts';
import {
  isValidDateString,
  sanitizeText,
  sanitizeVaultPath,
} from '../../shared/storage/pathSecurity.ts';
import type { LocalCalendarStore } from '../calendar/index.ts';
import {
  exportExperimentMarkdownToFolder,
  validateFieldNotePayload,
  validatePactPayload,
  validatePlusMinusNextPayload,
  validateResistancePayload,
  validateScriptPayload,
} from './experimentsStore.ts';

export function createExperimentsRouter(store: LocalCalendarStore): Router {
  const router = Router();

  router.get('/experiments', async (_req: Request, res: Response) => {
    try {
      const current = await store.read();
      res.json({
        pacts: current.pacts ?? [],
        fieldNotes: current.fieldNotes ?? [],
        cognitiveScripts: current.cognitiveScripts ?? [],
        resistanceLogs: current.resistanceLogs ?? [],
        plusMinusNext: current.plusMinusNext ?? [],
        ...(current.experimentsExportPath
          ? { experimentsExportPath: current.experimentsExportPath }
          : {}),
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to load experiments',
      });
    }
  });

  router.post('/experiments/pacts', async (req: Request, res: Response) => {
    try {
      const result = await store.mutate((current) => {
        const validated = validatePactPayload(
          req.body,
          current.categories,
          current.cognitiveScripts ?? []
        );
        if ('error' in validated) {
          throw new Error(validated.error);
        }
        const nextPacts = [...(current.pacts ?? []), validated];
        return {
          store: { ...current, pacts: nextPacts },
          result: { pact: validated, pacts: nextPacts },
        };
      });
      res.status(201).json(result);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to create pact',
      });
    }
  });

  router.put('/experiments/pacts/:id', async (req: Request, res: Response) => {
    const pactId = req.params.id;
    try {
      const result = await store.mutate((current) => {
        const list = current.pacts ?? [];
        const idx = list.findIndex((p) => p.id === pactId);
        if (idx === -1) {
          throw new Error('Pact not found');
        }
        const validated = validatePactPayload(
          req.body,
          current.categories,
          current.cognitiveScripts ?? [],
          list[idx]
        );
        if ('error' in validated) {
          throw new Error(validated.error);
        }
        const nextPacts = [...list];
        nextPacts[idx] = validated;
        return {
          store: { ...current, pacts: nextPacts },
          result: { pact: validated, pacts: nextPacts },
        };
      });
      res.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to update pact';
      res.status(msg === 'Pact not found' ? 404 : 400).json({ error: msg });
    }
  });

  router.post('/experiments/pacts/:id/checkin', async (req: Request, res: Response) => {
    const pactId = req.params.id;
    try {
      const result = await store.mutate((current) => {
        const list = current.pacts ?? [];
        const idx = list.findIndex((p) => p.id === pactId);
        if (idx === -1) {
          throw new Error('Pact not found');
        }
        const existing = list[idx];
        const date: string = isValidDateString(req.body?.date)
          ? req.body.date
          : new Date().toISOString().slice(0, 10);
        const status: PactCheckInStatus =
          req.body?.status === 'skipped-data' ? 'skipped-data' : 'done';
        const note = sanitizeText(req.body?.note, 400);
        const energy: EnergyImpact | undefined =
          req.body?.energy === 'fueled' ||
          req.body?.energy === 'neutral' ||
          req.body?.energy === 'drained'
            ? (req.body.energy as EnergyImpact)
            : undefined;

        const filtered = existing.checkIns.filter((c) => c.date !== date);
        const nextEntry: PactCheckIn = {
          date,
          status,
          ...(note ? { note } : {}),
          ...(energy ? { energy } : {}),
          createdAt: new Date().toISOString(),
        };
        const nextCheckIns: PactCheckIn[] =
          req.body?.remove === true
            ? filtered
            : [...filtered, nextEntry].sort((a, b) => a.date.localeCompare(b.date));

        const updated = {
          ...existing,
          checkIns: nextCheckIns,
          updatedAt: new Date().toISOString(),
        };
        const nextPacts = [...list];
        nextPacts[idx] = updated;
        return {
          store: { ...current, pacts: nextPacts },
          result: { pact: updated, pacts: nextPacts },
        };
      });
      res.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to log check-in';
      res.status(msg === 'Pact not found' ? 404 : 400).json({ error: msg });
    }
  });

  router.delete('/experiments/pacts/:id', async (req: Request, res: Response) => {
    const pactId = req.params.id;
    try {
      const result = await store.mutate((current) => {
        const list = current.pacts ?? [];
        const nextPacts = list.filter((p) => p.id !== pactId);
        if (nextPacts.length === list.length) {
          throw new Error('Pact not found');
        }
        return {
          store: { ...current, pacts: nextPacts },
          result: { pacts: nextPacts },
        };
      });
      res.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to delete pact';
      res.status(msg === 'Pact not found' ? 404 : 400).json({ error: msg });
    }
  });

  router.post('/experiments/field-notes', async (req: Request, res: Response) => {
    try {
      const result = await store.mutate((current) => {
        const validated = validateFieldNotePayload(
          req.body,
          current.pacts ?? []
        );
        if ('error' in validated) {
          throw new Error(validated.error);
        }
        const nextNotes = [validated, ...(current.fieldNotes ?? [])];
        return {
          store: { ...current, fieldNotes: nextNotes },
          result: { fieldNote: validated, fieldNotes: nextNotes },
        };
      });
      res.status(201).json(result);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to save field note',
      });
    }
  });

  router.delete('/experiments/field-notes/:id', async (req: Request, res: Response) => {
    const noteId = req.params.id;
    try {
      const result = await store.mutate((current) => {
        const list = current.fieldNotes ?? [];
        const nextNotes = list.filter((n) => n.id !== noteId);
        if (nextNotes.length === list.length) {
          throw new Error('Field note not found');
        }
        return {
          store: { ...current, fieldNotes: nextNotes },
          result: { fieldNotes: nextNotes },
        };
      });
      res.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to delete field note';
      res.status(msg === 'Field note not found' ? 404 : 400).json({ error: msg });
    }
  });

  router.post('/experiments/scripts', async (req: Request, res: Response) => {
    try {
      const result = await store.mutate((current) => {
        const validated = validateScriptPayload(req.body);
        if ('error' in validated) {
          throw new Error(validated.error);
        }
        const nextScripts = [validated, ...(current.cognitiveScripts ?? [])];
        return {
          store: { ...current, cognitiveScripts: nextScripts },
          result: { script: validated, cognitiveScripts: nextScripts },
        };
      });
      res.status(201).json(result);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to save cognitive script',
      });
    }
  });

  router.put('/experiments/scripts/:id', async (req: Request, res: Response) => {
    const scriptId = req.params.id;
    try {
      const result = await store.mutate((current) => {
        const list = current.cognitiveScripts ?? [];
        const idx = list.findIndex((s) => s.id === scriptId);
        if (idx === -1) {
          throw new Error('Cognitive script not found');
        }
        const validated = validateScriptPayload(req.body, list[idx]);
        if ('error' in validated) {
          throw new Error(validated.error);
        }
        const nextScripts = [...list];
        nextScripts[idx] = validated;
        return {
          store: { ...current, cognitiveScripts: nextScripts },
          result: { script: validated, cognitiveScripts: nextScripts },
        };
      });
      res.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to update script';
      res.status(msg === 'Cognitive script not found' ? 404 : 400).json({ error: msg });
    }
  });

  router.delete('/experiments/scripts/:id', async (req: Request, res: Response) => {
    const scriptId = req.params.id;
    try {
      const result = await store.mutate((current) => {
        const list = current.cognitiveScripts ?? [];
        const nextScripts = list.filter((s) => s.id !== scriptId);
        if (nextScripts.length === list.length) {
          throw new Error('Cognitive script not found');
        }
        return {
          store: { ...current, cognitiveScripts: nextScripts },
          result: { cognitiveScripts: nextScripts },
        };
      });
      res.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to delete script';
      res.status(msg === 'Cognitive script not found' ? 404 : 400).json({ error: msg });
    }
  });

  router.post('/experiments/resistance', async (req: Request, res: Response) => {
    try {
      const result = await store.mutate((current) => {
        const validated = validateResistancePayload(
          req.body,
          current.pacts ?? []
        );
        if ('error' in validated) {
          throw new Error(validated.error);
        }
        const nextLogs = [validated, ...(current.resistanceLogs ?? [])];
        return {
          store: { ...current, resistanceLogs: nextLogs },
          result: { resistanceLog: validated, resistanceLogs: nextLogs },
        };
      });
      res.status(201).json(result);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to log resistance check-in',
      });
    }
  });

  router.post('/experiments/reviews', async (req: Request, res: Response) => {
    try {
      const result = await store.mutate((current) => {
        const validated = validatePlusMinusNextPayload(
          req.body,
          current.pacts ?? []
        );
        if ('error' in validated) {
          throw new Error(validated.error);
        }
        const nextReviews = [validated, ...(current.plusMinusNext ?? [])];
        return {
          store: { ...current, plusMinusNext: nextReviews },
          result: { review: validated, plusMinusNext: nextReviews },
        };
      });
      res.status(201).json(result);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to save Plus-Minus-Next review',
      });
    }
  });

  router.delete('/experiments/reviews/:id', async (req: Request, res: Response) => {
    const reviewId = req.params.id;
    try {
      const result = await store.mutate((current) => {
        const list = current.plusMinusNext ?? [];
        const nextReviews = list.filter((r) => r.id !== reviewId);
        if (nextReviews.length === list.length) {
          throw new Error('Review not found');
        }
        return {
          store: { ...current, plusMinusNext: nextReviews },
          result: { plusMinusNext: nextReviews },
        };
      });
      res.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to delete review';
      res.status(msg === 'Review not found' ? 404 : 400).json({ error: msg });
    }
  });

  router.post('/experiments/export-markdown', async (req: Request, res: Response) => {
    try {
      const folderPath = sanitizeVaultPath(req.body?.folderPath);
      if (!folderPath) {
        res.status(400).json({ error: 'Valid Obsidian export folder path is required' });
        return;
      }
      const written = await exportExperimentMarkdownToFolder({
        folderPath,
        fileName: String(req.body?.fileName ?? 'Tiny Experiment Note'),
        markdown: String(req.body?.markdown ?? ''),
      });
      await store.mutate((current) => ({
        store: { ...current, experimentsExportPath: folderPath },
        result: folderPath,
      }));
      res.status(201).json({ filePath: written.filePath, folderPath });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to export Markdown note',
      });
    }
  });

  return router;
}

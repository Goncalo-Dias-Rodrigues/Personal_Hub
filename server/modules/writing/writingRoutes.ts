import crypto from 'node:crypto';
import { Router } from 'express';
import type { Request, Response } from 'express';
import type {
  StoryBibleCard,
  WritingCardCategory,
  WritingChapter,
  WritingFontFamily,
  WritingProject,
  WritingScene,
  WritingSceneStatus,
  WritingSnapshot,
} from '../../../src/shared/types/index.ts';
import {
  LocalWritingStore,
  applyDailyWordDelta,
  countWordsAndCharsFromHtml,
  exportWritingProjectToFolder,
  sanitizeWritingHtml,
  validateCreateProjectPayload,
} from './writingStore.ts';

export function createWritingRouter(writingStore: LocalWritingStore): Router {
  const router = Router();

  router.get('/writing', async (_req: Request, res: Response) => {
    try {
      const data = await writingStore.read();
      res.json(data);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to load writing store',
      });
    }
  });

  router.post('/writing/active-project', async (req: Request, res: Response) => {
    try {
      const projectId = typeof req.body?.projectId === 'string' ? req.body.projectId.trim() : '';
      const updated = await writingStore.mutate((current) => {
        const exists = current.projects.some((p) => p.id === projectId);
        return {
          store: {
            ...current,
            activeProjectId: exists ? projectId : current.activeProjectId,
          },
          result: exists ? projectId : current.activeProjectId,
        };
      });
      res.json({ activeProjectId: updated });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to switch project' });
    }
  });

  router.post('/writing/projects', async (req: Request, res: Response) => {
    try {
      const fields = validateCreateProjectPayload(req.body);
      const now = new Date().toISOString();
      const projectId = `proj-${crypto.randomUUID()}`;
      const chapterId = `chap-${crypto.randomUUID()}`;
      const sceneId = `scene-${crypto.randomUUID()}`;

      const outcome = await writingStore.mutate((current) => {
        const project: WritingProject = {
          id: projectId,
          title: fields.title,
          genre: fields.genre,
          logline: fields.logline,
          targetWordCount: fields.targetWordCount,
          dailyWordGoal: fields.dailyWordGoal,
          ...(fields.exportFolderPath ? { exportFolderPath: fields.exportFolderPath } : {}),
          activeSceneId: sceneId,
          preferredFont: 'serif',
          preferredFontSize: 17,
          createdAt: now,
          updatedAt: now,
        };
        const chapter: WritingChapter = {
          id: chapterId,
          projectId,
          title: 'Chapter 1',
          order: 0,
          summary: '',
          collapsed: false,
          createdAt: now,
          updatedAt: now,
        };
        const scene: WritingScene = {
          id: sceneId,
          projectId,
          chapterId,
          title: 'Opening Scene',
          order: 0,
          status: 'draft',
          contentHtml: '<p></p>',
          wordCount: 0,
          characterCount: 0,
          outlineNotes: '',
          storyNotes: '',
          linkedCardIds: [],
          createdAt: now,
          updatedAt: now,
        };
        const nextStore = {
          ...current,
          projects: [project, ...current.projects],
          chapters: [...current.chapters, chapter],
          scenes: [...current.scenes, scene],
          activeProjectId: project.id,
        };
        return { store: nextStore, result: nextStore };
      });
      res.status(201).json(outcome);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Failed to create writing project',
      });
    }
  });

  router.patch('/writing/projects/:id', async (req: Request, res: Response) => {
    try {
      const id = String(req.params.id ?? '').trim();
      const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
      const updated = await writingStore.mutate((current) => {
        const idx = current.projects.findIndex((p) => p.id === id);
        if (idx === -1) throw new Error('Writing project not found');
        const prev = current.projects[idx];
        const validFonts = new Set<WritingFontFamily>(['serif', 'sans', 'mono']);
        const nextProject: WritingProject = {
          ...prev,
          ...(typeof body.title === 'string' && body.title.trim()
            ? { title: body.title.trim().slice(0, 160) }
            : {}),
          ...(typeof body.genre === 'string' ? { genre: body.genre.trim().slice(0, 80) } : {}),
          ...(typeof body.logline === 'string'
            ? { logline: body.logline.replace(/\r\n/g, '\n').trim().slice(0, 1200) }
            : {}),
          ...(body.targetWordCount !== undefined && Number.isFinite(Number(body.targetWordCount))
            ? { targetWordCount: Math.max(0, Math.min(2_000_000, Math.round(Number(body.targetWordCount)))) }
            : {}),
          ...(body.dailyWordGoal !== undefined && Number.isFinite(Number(body.dailyWordGoal))
            ? { dailyWordGoal: Math.max(0, Math.min(100_000, Math.round(Number(body.dailyWordGoal)))) }
            : {}),
          ...(body.exportFolderPath === null || body.exportFolderPath === ''
            ? { exportFolderPath: undefined }
            : typeof body.exportFolderPath === 'string'
              ? { exportFolderPath: body.exportFolderPath.trim().slice(0, 400) }
              : {}),
          ...(typeof body.activeSceneId === 'string'
            ? { activeSceneId: body.activeSceneId.trim().slice(0, 80) }
            : {}),
          ...(typeof body.preferredFont === 'string' && validFonts.has(body.preferredFont as WritingFontFamily)
            ? { preferredFont: body.preferredFont as WritingFontFamily }
            : {}),
          ...(body.preferredFontSize !== undefined &&
          Number.isFinite(Number(body.preferredFontSize)) &&
          Number(body.preferredFontSize) >= 13 &&
          Number(body.preferredFontSize) <= 24
            ? { preferredFontSize: Math.round(Number(body.preferredFontSize)) }
            : {}),
          updatedAt: new Date().toISOString(),
        };
        const projects = [...current.projects];
        projects[idx] = nextProject;
        const nextStore = { ...current, projects };
        return { store: nextStore, result: nextProject };
      });
      res.json(updated);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update project' });
    }
  });

  router.delete('/writing/projects/:id', async (req: Request, res: Response) => {
    try {
      const id = String(req.params.id ?? '').trim();
      const nextStore = await writingStore.mutate((current) => {
        if (!current.projects.some((p) => p.id === id)) {
          throw new Error('Writing project not found');
        }
        const projects = current.projects.filter((p) => p.id !== id);
        const storeOut = {
          ...current,
          projects,
          chapters: current.chapters.filter((c) => c.projectId !== id),
          scenes: current.scenes.filter((s) => s.projectId !== id),
          cards: current.cards.filter((c) => c.projectId !== id),
          snapshots: current.snapshots.filter((sn) => sn.projectId !== id),
          activeProjectId:
            current.activeProjectId === id ? projects[0]?.id : current.activeProjectId,
        };
        return { store: storeOut, result: storeOut };
      });
      res.json(nextStore);
    } catch (err) {
      res.status(404).json({ error: err instanceof Error ? err.message : 'Project not found' });
    }
  });

  router.post('/writing/chapters', async (req: Request, res: Response) => {
    try {
      const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
      const projectId = typeof body.projectId === 'string' ? body.projectId.trim() : '';
      const now = new Date().toISOString();
      const result = await writingStore.mutate((current) => {
        if (!current.projects.some((p) => p.id === projectId)) {
          throw new Error('Project not found');
        }
        const projectChapters = current.chapters.filter((c) => c.projectId === projectId);
        const nextOrder =
          projectChapters.reduce((max, c) => Math.max(max, c.order), -1) + 1;
        const chapterId = `chap-${crypto.randomUUID()}`;
        const chapter: WritingChapter = {
          id: chapterId,
          projectId,
          title:
            typeof body.title === 'string' && body.title.trim()
              ? body.title.trim().slice(0, 160)
              : `Chapter ${projectChapters.length + 1}`,
          order: nextOrder,
          summary: typeof body.summary === 'string' ? body.summary.slice(0, 4000) : '',
          collapsed: false,
          createdAt: now,
          updatedAt: now,
        };
        const sceneId = `scene-${crypto.randomUUID()}`;
        const firstScene: WritingScene = {
          id: sceneId,
          projectId,
          chapterId,
          title:
            typeof body.initialSceneTitle === 'string' && body.initialSceneTitle.trim()
              ? body.initialSceneTitle.trim().slice(0, 160)
              : 'Scene 1',
          order: 0,
          status: 'draft',
          contentHtml: '<p></p>',
          wordCount: 0,
          characterCount: 0,
          outlineNotes: '',
          storyNotes: '',
          linkedCardIds: [],
          createdAt: now,
          updatedAt: now,
        };
        const nextStore = {
          ...current,
          chapters: [...current.chapters, chapter],
          scenes: [...current.scenes, firstScene],
        };
        return { store: nextStore, result: { chapter, firstScene } };
      });
      res.status(201).json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create chapter' });
    }
  });

  router.patch('/writing/chapters/:id', async (req: Request, res: Response) => {
    try {
      const id = String(req.params.id ?? '').trim();
      const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
      const updated = await writingStore.mutate((current) => {
        const idx = current.chapters.findIndex((c) => c.id === id);
        if (idx === -1) throw new Error('Chapter not found');
        const prev = current.chapters[idx];
        const nextChapter: WritingChapter = {
          ...prev,
          ...(typeof body.title === 'string' && body.title.trim()
            ? { title: body.title.trim().slice(0, 160) }
            : {}),
          ...(typeof body.summary === 'string' ? { summary: body.summary.slice(0, 4000) } : {}),
          ...(typeof body.collapsed === 'boolean' ? { collapsed: body.collapsed } : {}),
          ...(typeof body.order === 'number' && Number.isFinite(body.order)
            ? { order: body.order }
            : {}),
          updatedAt: new Date().toISOString(),
        };
        const chapters = [...current.chapters];
        chapters[idx] = nextChapter;
        return { store: { ...current, chapters }, result: nextChapter };
      });
      res.json(updated);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update chapter' });
    }
  });

  router.post('/writing/chapters/reorder', async (req: Request, res: Response) => {
    try {
      const orderedIds: string[] = Array.isArray(req.body?.orderedIds)
        ? (req.body.orderedIds as unknown[]).filter((x): x is string => typeof x === 'string')
        : [];
      const orderMap = new Map<string, number>(
        orderedIds.map((id, idx) => [id, idx])
      );
      const chapters = await writingStore.mutate((current) => {
        const nextChapters = current.chapters.map((c) =>
          orderMap.has(c.id) ? { ...c, order: orderMap.get(c.id)! } : c
        );
        return { store: { ...current, chapters: nextChapters }, result: nextChapters };
      });
      res.json({ chapters });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to reorder chapters' });
    }
  });

  router.delete('/writing/chapters/:id', async (req: Request, res: Response) => {
    try {
      const id = String(req.params.id ?? '').trim();
      const nextStore = await writingStore.mutate((current) => {
        const target = current.chapters.find((c) => c.id === id);
        if (!target) throw new Error('Chapter not found');
        const storeOut = {
          ...current,
          chapters: current.chapters.filter((c) => c.id !== id),
          scenes: current.scenes.filter((s) => s.chapterId !== id),
        };
        return { store: storeOut, result: storeOut };
      });
      res.json(nextStore);
    } catch (err) {
      res.status(404).json({ error: err instanceof Error ? err.message : 'Chapter not found' });
    }
  });

  router.post('/writing/scenes', async (req: Request, res: Response) => {
    try {
      const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
      const projectId = typeof body.projectId === 'string' ? body.projectId.trim() : '';
      const chapterId = typeof body.chapterId === 'string' ? body.chapterId.trim() : '';
      const now = new Date().toISOString();
      const scene = await writingStore.mutate((current) => {
        const chapter = current.chapters.find(
          (c) => c.id === chapterId && c.projectId === projectId
        );
        if (!chapter) throw new Error('Chapter not found');
        const chScenes = current.scenes.filter((s) => s.chapterId === chapterId);
        const nextOrder = chScenes.reduce((max, s) => Math.max(max, s.order), -1) + 1;
        const contentHtml = sanitizeWritingHtml(body.contentHtml);
        const counts = countWordsAndCharsFromHtml(contentHtml);
        const validStatuses = new Set<WritingSceneStatus>(['outline', 'draft', 'revising', 'final']);
        const newScene: WritingScene = {
          id: `scene-${crypto.randomUUID()}`,
          projectId,
          chapterId,
          title:
            typeof body.title === 'string' && body.title.trim()
              ? body.title.trim().slice(0, 160)
              : `Scene ${chScenes.length + 1}`,
          order: nextOrder,
          status:
            typeof body.status === 'string' && validStatuses.has(body.status as WritingSceneStatus)
              ? (body.status as WritingSceneStatus)
              : 'draft',
          contentHtml,
          wordCount: counts.wordCount,
          characterCount: counts.characterCount,
          outlineNotes: typeof body.outlineNotes === 'string' ? body.outlineNotes.slice(0, 20000) : '',
          storyNotes: typeof body.storyNotes === 'string' ? body.storyNotes.slice(0, 20000) : '',
          linkedCardIds: [],
          createdAt: now,
          updatedAt: now,
        };
        return {
          store: { ...current, scenes: [...current.scenes, newScene] },
          result: newScene,
        };
      });
      res.status(201).json(scene);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create scene' });
    }
  });

  router.patch('/writing/scenes/:id', async (req: Request, res: Response) => {
    try {
      const id = String(req.params.id ?? '').trim();
      const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
      const validStatuses = new Set<WritingSceneStatus>(['outline', 'draft', 'revising', 'final']);
      const outcome = await writingStore.mutate((current) => {
        const idx = current.scenes.findIndex((s) => s.id === id);
        if (idx === -1) throw new Error('Scene not found');
        const prev = current.scenes[idx];
        const nextContent =
          body.contentHtml !== undefined ? sanitizeWritingHtml(body.contentHtml) : prev.contentHtml;
        const counts = countWordsAndCharsFromHtml(nextContent);
        const nextDailyLogs =
          body.contentHtml !== undefined
            ? applyDailyWordDelta(current.dailyWordLogs, prev.wordCount, counts.wordCount)
            : current.dailyWordLogs;

        const targetChapterId =
          typeof body.chapterId === 'string' &&
          current.chapters.some((c) => c.id === body.chapterId && c.projectId === prev.projectId)
            ? body.chapterId
            : prev.chapterId;

        const nextScene: WritingScene = {
          ...prev,
          chapterId: targetChapterId,
          ...(typeof body.title === 'string' && body.title.trim()
            ? { title: body.title.trim().slice(0, 160) }
            : {}),
          ...(typeof body.order === 'number' && Number.isFinite(body.order)
            ? { order: body.order }
            : {}),
          ...(typeof body.status === 'string' && validStatuses.has(body.status as WritingSceneStatus)
            ? { status: body.status as WritingSceneStatus }
            : {}),
          contentHtml: nextContent,
          wordCount: counts.wordCount,
          characterCount: counts.characterCount,
          ...(typeof body.outlineNotes === 'string'
            ? { outlineNotes: body.outlineNotes.slice(0, 20000) }
            : {}),
          ...(typeof body.storyNotes === 'string'
            ? { storyNotes: body.storyNotes.slice(0, 20000) }
            : {}),
          ...(Array.isArray(body.linkedCardIds)
            ? {
                linkedCardIds: body.linkedCardIds
                  .filter((cid): cid is string => typeof cid === 'string')
                  .slice(0, 50),
              }
            : {}),
          updatedAt: new Date().toISOString(),
        };

        const scenes = [...current.scenes];
        scenes[idx] = nextScene;

        const projects = current.projects.map((p) =>
          p.id === prev.projectId
            ? { ...p, updatedAt: nextScene.updatedAt }
            : p
        );

        return {
          store: {
            ...current,
            projects,
            scenes,
            dailyWordLogs: nextDailyLogs,
          },
          result: { scene: nextScene, dailyWordLogs: nextDailyLogs },
        };
      });
      res.json(outcome);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to save scene' });
    }
  });

  router.post('/writing/scenes/reorder', async (req: Request, res: Response) => {
    try {
      const updates = Array.isArray(req.body?.items) ? req.body.items : [];
      const updateMap = new Map<string, { order: number; chapterId?: string }>();
      for (const item of updates) {
        if (item && typeof item === 'object' && typeof item.id === 'string' && Number.isFinite(Number(item.order))) {
          updateMap.set(item.id, {
            order: Number(item.order),
            ...(typeof item.chapterId === 'string' ? { chapterId: item.chapterId } : {}),
          });
        }
      }
      const scenes = await writingStore.mutate((current) => {
        const nextScenes = current.scenes.map((s) => {
          const patch = updateMap.get(s.id);
          if (!patch) return s;
          return {
            ...s,
            order: patch.order,
            ...(patch.chapterId ? { chapterId: patch.chapterId } : {}),
          };
        });
        return { store: { ...current, scenes: nextScenes }, result: nextScenes };
      });
      res.json({ scenes });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to reorder scenes' });
    }
  });

  router.delete('/writing/scenes/:id', async (req: Request, res: Response) => {
    try {
      const id = String(req.params.id ?? '').trim();
      const nextStore = await writingStore.mutate((current) => {
        if (!current.scenes.some((s) => s.id === id)) {
          throw new Error('Scene not found');
        }
        const scenes = current.scenes.filter((s) => s.id !== id);
        return { store: { ...current, scenes }, result: scenes };
      });
      res.json({ scenes: nextStore });
    } catch (err) {
      res.status(404).json({ error: err instanceof Error ? err.message : 'Scene not found' });
    }
  });

  router.post('/writing/cards', async (req: Request, res: Response) => {
    try {
      const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
      const projectId = typeof body.projectId === 'string' ? body.projectId.trim() : '';
      const validCats = new Set<WritingCardCategory>(['character', 'setting', 'worldbuilding', 'plot']);
      const now = new Date().toISOString();
      const card = await writingStore.mutate((current) => {
        if (!current.projects.some((p) => p.id === projectId)) {
          throw new Error('Project not found');
        }
        const nextCard: StoryBibleCard = {
          id: `card-${crypto.randomUUID()}`,
          projectId,
          category:
            typeof body.category === 'string' && validCats.has(body.category as WritingCardCategory)
              ? (body.category as WritingCardCategory)
              : 'character',
          name:
            typeof body.name === 'string' && body.name.trim()
              ? body.name.trim().slice(0, 140)
              : 'New Character',
          roleOrTagline:
            typeof body.roleOrTagline === 'string' ? body.roleOrTagline.trim().slice(0, 180) : '',
          summary: typeof body.summary === 'string' ? body.summary.slice(0, 2000) : '',
          details: typeof body.details === 'string' ? body.details.slice(0, 16000) : '',
          tags: Array.isArray(body.tags)
            ? body.tags
                .filter((t): t is string => typeof t === 'string')
                .map((t) => t.trim().slice(0, 40))
                .filter(Boolean)
                .slice(0, 12)
            : [],
          createdAt: now,
          updatedAt: now,
        };
        return {
          store: { ...current, cards: [nextCard, ...current.cards] },
          result: nextCard,
        };
      });
      res.status(201).json(card);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create Story Bible card' });
    }
  });

  router.patch('/writing/cards/:id', async (req: Request, res: Response) => {
    try {
      const id = String(req.params.id ?? '').trim();
      const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
      const validCats = new Set<WritingCardCategory>(['character', 'setting', 'worldbuilding', 'plot']);
      const updated = await writingStore.mutate((current) => {
        const idx = current.cards.findIndex((c) => c.id === id);
        if (idx === -1) throw new Error('Story Bible card not found');
        const prev = current.cards[idx];
        const nextCard: StoryBibleCard = {
          ...prev,
          ...(typeof body.category === 'string' && validCats.has(body.category as WritingCardCategory)
            ? { category: body.category as WritingCardCategory }
            : {}),
          ...(typeof body.name === 'string' && body.name.trim()
            ? { name: body.name.trim().slice(0, 140) }
            : {}),
          ...(typeof body.roleOrTagline === 'string'
            ? { roleOrTagline: body.roleOrTagline.trim().slice(0, 180) }
            : {}),
          ...(typeof body.summary === 'string' ? { summary: body.summary.slice(0, 2000) } : {}),
          ...(typeof body.details === 'string' ? { details: body.details.slice(0, 16000) } : {}),
          ...(Array.isArray(body.tags)
            ? {
                tags: body.tags
                  .filter((t): t is string => typeof t === 'string')
                  .map((t) => t.trim().slice(0, 40))
                  .filter(Boolean)
                  .slice(0, 12),
              }
            : {}),
          updatedAt: new Date().toISOString(),
        };
        const cards = [...current.cards];
        cards[idx] = nextCard;
        return { store: { ...current, cards }, result: nextCard };
      });
      res.json(updated);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update card' });
    }
  });

  router.delete('/writing/cards/:id', async (req: Request, res: Response) => {
    try {
      const id = String(req.params.id ?? '').trim();
      await writingStore.mutate((current) => {
        if (!current.cards.some((c) => c.id === id)) throw new Error('Card not found');
        return {
          store: {
            ...current,
            cards: current.cards.filter((c) => c.id !== id),
            scenes: current.scenes.map((s) => ({
              ...s,
              linkedCardIds: s.linkedCardIds.filter((cid) => cid !== id),
            })),
          },
          result: true,
        };
      });
      res.json({ deleted: id });
    } catch (err) {
      res.status(404).json({ error: err instanceof Error ? err.message : 'Card not found' });
    }
  });

  router.post('/writing/snapshots', async (req: Request, res: Response) => {
    try {
      const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
      const sceneId = typeof body.sceneId === 'string' ? body.sceneId.trim() : '';
      const labelInput = typeof body.label === 'string' ? body.label.trim().slice(0, 140) : '';
      const snapshot = await writingStore.mutate((current) => {
        const scene = current.scenes.find((s) => s.id === sceneId);
        if (!scene) throw new Error('Scene not found');
        const contentHtml =
          body.contentHtml !== undefined ? sanitizeWritingHtml(body.contentHtml) : scene.contentHtml;
        const counts = countWordsAndCharsFromHtml(contentHtml);
        const now = new Date().toISOString();
        const snap: WritingSnapshot = {
          id: `snap-${crypto.randomUUID()}`,
          projectId: scene.projectId,
          sceneId: scene.id,
          sceneTitle: scene.title,
          label: labelInput || `Snapshot (${counts.wordCount} words)`,
          contentHtml,
          wordCount: counts.wordCount,
          createdAt: now,
        };
        const nextSnapshots = [snap, ...current.snapshots].slice(0, 500);
        return { store: { ...current, snapshots: nextSnapshots }, result: snap };
      });
      res.status(201).json(snapshot);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create snapshot' });
    }
  });

  router.post('/writing/snapshots/:id/restore', async (req: Request, res: Response) => {
    try {
      const id = String(req.params.id ?? '').trim();
      const outcome = await writingStore.mutate((current) => {
        const snap = current.snapshots.find((s) => s.id === id);
        if (!snap) throw new Error('Snapshot not found');
        const sceneIdx = current.scenes.findIndex((s) => s.id === snap.sceneId);
        if (sceneIdx === -1) throw new Error('Target scene no longer exists');
        const currentScene = current.scenes[sceneIdx];
        const now = new Date().toISOString();

        const safetySnap: WritingSnapshot = {
          id: `snap-${crypto.randomUUID()}`,
          projectId: currentScene.projectId,
          sceneId: currentScene.id,
          sceneTitle: currentScene.title,
          label: `Auto-backup before restoring "${snap.label}"`,
          contentHtml: currentScene.contentHtml,
          wordCount: currentScene.wordCount,
          createdAt: now,
        };

        const restoredHtml = sanitizeWritingHtml(snap.contentHtml);
        const counts = countWordsAndCharsFromHtml(restoredHtml);
        const updatedScene: WritingScene = {
          ...currentScene,
          contentHtml: restoredHtml,
          wordCount: counts.wordCount,
          characterCount: counts.characterCount,
          updatedAt: now,
        };
        const scenes = [...current.scenes];
        scenes[sceneIdx] = updatedScene;

        const snapshots = [safetySnap, ...current.snapshots].slice(0, 500);
        return {
          store: { ...current, scenes, snapshots },
          result: { scene: updatedScene, safetySnapshot: safetySnap, snapshots },
        };
      });
      res.json(outcome);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to restore snapshot' });
    }
  });

  router.delete('/writing/snapshots/:id', async (req: Request, res: Response) => {
    try {
      const id = String(req.params.id ?? '').trim();
      await writingStore.mutate((current) => {
        if (!current.snapshots.some((s) => s.id === id)) throw new Error('Snapshot not found');
        return {
          store: { ...current, snapshots: current.snapshots.filter((s) => s.id !== id) },
          result: true,
        };
      });
      res.json({ deleted: id });
    } catch (err) {
      res.status(404).json({ error: err instanceof Error ? err.message : 'Snapshot not found' });
    }
  });

  router.post('/writing/export-folder', async (req: Request, res: Response) => {
    try {
      const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
      const projectId = typeof body.projectId === 'string' ? body.projectId.trim() : '';
      const format =
        body.format === 'md' || body.format === 'txt' || body.format === 'html'
          ? body.format
          : 'html';
      const folderPath = typeof body.folderPath === 'string' ? body.folderPath.trim() : '';

      const data = await writingStore.read();
      const project = data.projects.find((p) => p.id === projectId);
      if (!project) {
        res.status(404).json({ error: 'Writing project not found' });
        return;
      }

      const targetFolder = folderPath || project.exportFolderPath || '';
      const result = await exportWritingProjectToFolder({
        folderPath: targetFolder,
        project,
        chapters: data.chapters.filter((c) => c.projectId === project.id),
        scenes: data.scenes.filter((s) => s.projectId === project.id),
        cards: data.cards.filter((c) => c.projectId === project.id),
        format,
      });

      if (folderPath && folderPath !== project.exportFolderPath) {
        await writingStore.mutate((current) => ({
          store: {
            ...current,
            projects: current.projects.map((p) =>
              p.id === project.id ? { ...p, exportFolderPath: folderPath } : p
            ),
          },
          result: true,
        }));
      }

      res.status(201).json(result);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Failed to export writing folder',
      });
    }
  });

  return router;
}

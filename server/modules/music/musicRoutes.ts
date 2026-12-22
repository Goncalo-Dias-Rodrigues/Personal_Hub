import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { Router } from 'express';
import type { Request, Response } from 'express';
import { assertInsideDir } from '../../shared/storage/pathSecurity.ts';
import type { LocalCalendarStore } from '../calendar/index.ts';
import {
  COVER_FILENAME_RE,
  DEFAULT_MUSIC_VAULT_PATH,
  MAX_COVER_IMAGE_BYTES,
  attachAlbumCovers,
  coverMimeFromFilename,
  detectImageExtensionFromBuffer,
  sanitizeObsidianName,
} from './musicCoverService.ts';
import {
  initializeMusicVaultStructure,
  readMusicLibrary,
  sanitizeVaultPath,
  saveAlbumToVault,
  saveArtistToVault,
} from './musicVault.ts';

export function createMusicRouter(store: LocalCalendarStore): Router {
  const router = Router();
  const coversDir = assertInsideDir(
    store.getDataDir(),
    path.join(store.getDataDir(), 'music-covers')
  );

  router.get('/music', async (_req: Request, res: Response) => {
    try {
      const current = await store.read();
      const vaultPath = current.musicVaultPath || DEFAULT_MUSIC_VAULT_PATH;
      const library = await readMusicLibrary(vaultPath);
      res.json(attachAlbumCovers(library, current.musicAlbumCovers));
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to read Music vault',
      });
    }
  });

  router.put('/music/config', async (req: Request, res: Response) => {
    try {
      const cleanPath = sanitizeVaultPath(req.body?.vaultPath);
      if (!cleanPath) {
        res.status(400).json({ error: 'Valid Music folder path is required' });
        return;
      }
      const covers = await store.mutate((current) => ({
        store: { ...current, musicVaultPath: cleanPath },
        result: current.musicAlbumCovers,
      }));
      const library = await readMusicLibrary(cleanPath);
      res.json(attachAlbumCovers(library, covers));
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Failed to update Music folder path',
      });
    }
  });

  router.post('/music/init', async (req: Request, res: Response) => {
    try {
      const current = await store.read();
      const requested = sanitizeVaultPath(req.body?.vaultPath);
      const targetPath = requested || current.musicVaultPath || DEFAULT_MUSIC_VAULT_PATH;
      if (requested && requested !== current.musicVaultPath) {
        await store.mutate((st) => ({
          store: { ...st, musicVaultPath: requested },
          result: requested,
        }));
      }
      const library = await initializeMusicVaultStructure(targetPath);
      res.json(attachAlbumCovers(library, current.musicAlbumCovers));
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Failed to initialize Music folder',
      });
    }
  });

  router.post('/music/albums', async (req: Request, res: Response) => {
    try {
      const current = await store.read();
      const vaultPath = current.musicVaultPath || DEFAULT_MUSIC_VAULT_PATH;
      const newTitle = sanitizeObsidianName(String(req.body?.title ?? ''), 140);
      const origTitle =
        typeof req.body?.originalTitle === 'string'
          ? sanitizeObsidianName(req.body.originalTitle, 140)
          : '';

      const library = await saveAlbumToVault({
        vaultPath,
        title: String(req.body?.title ?? ''),
        originalTitle:
          typeof req.body?.originalTitle === 'string' ? req.body.originalTitle : undefined,
        artistName: String(req.body?.artistName ?? ''),
        date: String(req.body?.date ?? ''),
        rating: req.body?.rating,
        likedSongs: Array.isArray(req.body?.likedSongs) ? req.body.likedSongs : [],
      });

      let covers = current.musicAlbumCovers;
      if (
        origTitle &&
        newTitle &&
        origTitle.toLowerCase() !== newTitle.toLowerCase() &&
        covers?.[origTitle.toLowerCase()]
      ) {
        covers = await store.mutate((st) => {
          const nextCovers = { ...(st.musicAlbumCovers ?? {}) };
          const existingCover = nextCovers[origTitle.toLowerCase()];
          if (existingCover) {
            delete nextCovers[origTitle.toLowerCase()];
            nextCovers[newTitle.toLowerCase()] = existingCover;
          }
          return {
            store: { ...st, musicAlbumCovers: nextCovers },
            result: nextCovers,
          };
        });
      }

      res.status(201).json(attachAlbumCovers(library, covers));
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to save album markdown',
      });
    }
  });

  router.get('/music/covers/:fileName', async (req: Request, res: Response) => {
    try {
      const rawName = String(req.params.fileName ?? '').trim();
      if (!COVER_FILENAME_RE.test(rawName)) {
        res.status(404).end();
        return;
      }
      const filePath = assertInsideDir(coversDir, path.join(coversDir, rawName));
      const data = await fs.readFile(filePath);
      res.setHeader('Content-Type', coverMimeFromFilename(rawName));
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      res.send(data);
    } catch {
      res.status(404).end();
    }
  });

  router.post('/music/albums/cover', async (req: Request, res: Response) => {
    try {
      const albumTitle = sanitizeObsidianName(req.body?.albumTitle, 140);
      if (!albumTitle) {
        res.status(400).json({ error: 'Album title is required to link a cover photo' });
        return;
      }
      const dataUrl = typeof req.body?.dataUrl === 'string' ? req.body.dataUrl.trim() : '';
      const match = /^data:(image\/(?:png|jpeg|jpg|webp|gif));base64,([A-Za-z0-9+/=\s]+)$/i.exec(
        dataUrl
      );
      if (!match) {
        res.status(400).json({
          error: 'Invalid image payload. Supported formats: PNG, JPG, WEBP, GIF.',
        });
        return;
      }

      const buf = Buffer.from(match[2].replace(/\s+/g, ''), 'base64');
      if (buf.length === 0 || buf.length > MAX_COVER_IMAGE_BYTES) {
        res.status(400).json({ error: 'Album cover image must be under 6 MB.' });
        return;
      }

      const detected = detectImageExtensionFromBuffer(buf);
      if (!detected) {
        res.status(400).json({
          error: 'Image file could not be verified as PNG, JPG, WEBP, or GIF.',
        });
        return;
      }

      await fs.mkdir(coversDir, { recursive: true });
      const newFileName = `cover-${crypto.randomUUID()}.${detected.ext}`;
      const newPath = assertInsideDir(coversDir, path.join(coversDir, newFileName));
      const tmpPath = assertInsideDir(coversDir, path.join(coversDir, `.tmp-${newFileName}`));
      await fs.writeFile(tmpPath, buf);
      await fs.rename(tmpPath, newPath);

      const key = albumTitle.toLowerCase();
      const { covers, oldFileToRemove } = await store.mutate((current) => {
        const nextCovers = { ...(current.musicAlbumCovers ?? {}) };
        const prevFile = nextCovers[key];
        nextCovers[key] = newFileName;
        const stillReferenced =
          prevFile &&
          prevFile !== newFileName &&
          Object.values(nextCovers).includes(prevFile);
        return {
          store: { ...current, musicAlbumCovers: nextCovers },
          result: {
            covers: nextCovers,
            oldFileToRemove: prevFile && !stillReferenced ? prevFile : undefined,
          },
        };
      });

      if (oldFileToRemove && COVER_FILENAME_RE.test(oldFileToRemove)) {
        try {
          await fs.unlink(assertInsideDir(coversDir, path.join(coversDir, oldFileToRemove)));
        } catch {
          // ignore cleanup failures
        }
      }

      const current = await store.read();
      const vaultPath = current.musicVaultPath || DEFAULT_MUSIC_VAULT_PATH;
      const library = await readMusicLibrary(vaultPath);
      res.status(201).json(attachAlbumCovers(library, covers));
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to upload album cover photo',
      });
    }
  });

  router.delete('/music/albums/cover', async (req: Request, res: Response) => {
    try {
      const rawTitle =
        typeof req.body?.albumTitle === 'string'
          ? req.body.albumTitle
          : typeof req.query?.albumTitle === 'string'
            ? req.query.albumTitle
            : '';
      const albumTitle = sanitizeObsidianName(rawTitle, 140);
      if (!albumTitle) {
        res.status(400).json({ error: 'Album title is required' });
        return;
      }
      const key = albumTitle.toLowerCase();
      const { covers, oldFileToRemove } = await store.mutate((current) => {
        const nextCovers = { ...(current.musicAlbumCovers ?? {}) };
        const prevFile = nextCovers[key];
        delete nextCovers[key];
        const stillReferenced =
          prevFile && Object.values(nextCovers).includes(prevFile);
        return {
          store: { ...current, musicAlbumCovers: nextCovers },
          result: {
            covers: nextCovers,
            oldFileToRemove: prevFile && !stillReferenced ? prevFile : undefined,
          },
        };
      });

      if (oldFileToRemove && COVER_FILENAME_RE.test(oldFileToRemove)) {
        try {
          await fs.unlink(assertInsideDir(coversDir, path.join(coversDir, oldFileToRemove)));
        } catch {
          // ignore
        }
      }

      const current = await store.read();
      const vaultPath = current.musicVaultPath || DEFAULT_MUSIC_VAULT_PATH;
      const library = await readMusicLibrary(vaultPath);
      res.json(attachAlbumCovers(library, covers));
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to remove album cover photo',
      });
    }
  });

  router.post('/music/artists', async (req: Request, res: Response) => {
    try {
      const current = await store.read();
      const vaultPath = current.musicVaultPath || DEFAULT_MUSIC_VAULT_PATH;
      const rawStatus = req.body?.status;
      const status =
        rawStatus === 'to-listen' || rawStatus === 'para-ouvir'
          ? 'to-listen'
          : 'listened';
      const library = await saveArtistToVault({
        vaultPath,
        name: String(req.body?.name ?? ''),
        status,
        albums: Array.isArray(req.body?.albums) ? req.body.albums : [],
        createFile: req.body?.createFile !== false,
      });
      res.status(201).json(attachAlbumCovers(library, current.musicAlbumCovers));
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to save artist markdown',
      });
    }
  });

  return router;
}

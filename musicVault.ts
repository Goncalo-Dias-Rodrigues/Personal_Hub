import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type {
  MusicAlbum,
  MusicArtist,
  MusicArtistStatus,
  MusicLibraryState,
  MusicLikedSong,
} from './src/types/calendar.ts';

export const DEFAULT_MUSIC_VAULT_PATH =
  'C:\\Users\\Gdrtu\\Documents\\Obsidian\\Life\\Life Long Goals\\Música';

const INVALID_FILENAME_CHARS_RE = /[<>:"/\\|?*\x00-\x1F]/g;
const DD_MM_YYYY_RE = /^(\d{2})\/(\d{2})\/(\d{4})$/;
const RATING_LINE_RE = /^rating\s*:\s*([0-9]+(?:[.,][0-9]+)?)(?:\s*\/\s*10)?\s*$/i;
const WIKILINK_BULLET_RE = /^\s*-\s*\[\[(.+?)\]\]\s*$/;
const PLAIN_BULLET_RE = /^\s*-\s+(.*)$/;
const STANDALONE_WIKILINK_RE = /^\s*\[\[(.+?)\]\]\s*$/;

export function normalizeAlbumRating(raw: unknown): number | undefined {
  if (raw === undefined || raw === null || raw === '') return undefined;
  const num =
    typeof raw === 'string' ? Number(raw.trim().replace(',', '.')) : Number(raw);
  if (!Number.isFinite(num) || num < 0 || num > 10) {
    throw new Error('Album rating must be between 0 and 10');
  }
  return Math.round(num * 100) / 100;
}

function formatRatingNumber(val: number): string {
  const rounded = Math.round(val * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : String(rounded);
}

let musicWriteQueue: Promise<void> = Promise.resolve();

function withMusicWriteLock<T>(fn: () => Promise<T>): Promise<T> {
  const next = musicWriteQueue.then(fn);
  musicWriteQueue = next.then(
    () => undefined,
    () => undefined
  );
  return next;
}

export function sanitizeVaultPath(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed || trimmed.includes('\0') || trimmed.length > 500) {
    return '';
  }
  return /^[a-zA-Z]:[\\/]/.test(trimmed) && process.platform !== 'win32'
    ? trimmed
    : path.normalize(trimmed);
}

export function sanitizeObsidianName(raw: unknown, maxLen = 140): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\r\n\t\x00-\x1F]/g, ' ')
    .replace(/\[\[|\]\]/g, '')
    .trim()
    .slice(0, maxLen);
}

export function toSafeMarkdownBaseName(name: string): string {
  const cleaned = name
    .replace(INVALID_FILENAME_CHARS_RE, '')
    .replace(/\.\./g, '')
    .replace(/^[.\s]+|[.\s]+$/g, '')
    .trim();
  if (!cleaned || cleaned === '.' || cleaned === '..') {
    throw new Error('Name contains no valid filename characters');
  }
  return cleaned;
}

export function assertInsideVaultDir(baseDir: string, targetPath: string): string {
  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(targetPath);
  const cmpBase =
    process.platform === 'win32' ? resolvedBase.toLowerCase() : resolvedBase;
  const cmpTarget =
    process.platform === 'win32' ? resolvedTarget.toLowerCase() : resolvedTarget;
  if (
    cmpTarget !== cmpBase &&
    !cmpTarget.startsWith(cmpBase + path.sep)
  ) {
    throw new Error('Resolved path escapes the configured Music vault folder');
  }
  return resolvedTarget;
}

export function isValidDisplayDate(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  const match = DD_MM_YYYY_RE.exec(raw.trim());
  if (!match) return false;
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  const d = new Date(Date.UTC(year, month - 1, day));
  return (
    d.getUTCFullYear() === year &&
    d.getUTCMonth() === month - 1 &&
    d.getUTCDate() === day
  );
}

export function formatTodayDisplayDate(): string {
  const now = new Date();
  const dd = String(now.getDate()).padStart(2, '0');
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const yyyy = String(now.getFullYear());
  return `${dd}/${mm}/${yyyy}`;
}

async function pathExists(p: string): Promise<boolean> {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}

async function readUtf8IfExists(filePath: string): Promise<string | null> {
  try {
    return await fs.readFile(filePath, 'utf-8');
  } catch {
    return null;
  }
}

async function atomicWriteUtf8(filePath: string, content: string): Promise<void> {
  const dir = path.dirname(filePath);
  await fs.mkdir(dir, { recursive: true });
  const tmp = assertInsideVaultDir(
    dir,
    path.join(dir, `.tempo-tmp-${crypto.randomUUID()}.md`)
  );
  await fs.writeFile(tmp, content, 'utf-8');
  await fs.rename(tmp, filePath);
}

function detectLineEnding(text: string | null): '\r\n' | '\n' {
  if (text && text.includes('\r\n')) return '\r\n';
  return '\n';
}

function splitLines(text: string): string[] {
  return text.replace(/\r\n/g, '\n').split('\n');
}

function parseAlbunsIndex(content: string | null): string[] {
  if (!content) return [];
  const names: string[] = [];
  const seen = new Set<string>();
  for (const line of splitLines(content)) {
    const m = WIKILINK_BULLET_RE.exec(line);
    if (m) {
      const name = m[1].trim();
      if (name && !seen.has(name.toLowerCase())) {
        seen.add(name.toLowerCase());
        names.push(name);
      }
    }
  }
  return names;
}

function parseArtistasIndex(content: string | null): {
  ouvi: string[];
  paraOuvir: string[];
} {
  if (!content) return { ouvi: [], paraOuvir: [] };
  const ouvi: string[] = [];
  const paraOuvir: string[] = [];
  const seenOuvi = new Set<string>();
  const seenPara = new Set<string>();

  let section: 'none' | 'ouvi' | 'para-ouvir' = 'none';
  for (const rawLine of splitLines(content)) {
    const line = rawLine.trim();
    if (/^###\s+ouvi\b/i.test(line)) {
      section = 'ouvi';
      continue;
    }
    if (/^###\s+para\s+ouvir\b/i.test(line)) {
      section = 'para-ouvir';
      continue;
    }
    if (/^#{1,6}\s+/.test(line)) {
      section = 'none';
      continue;
    }
    const m = WIKILINK_BULLET_RE.exec(rawLine);
    if (m) {
      const name = m[1].trim();
      if (!name) continue;
      if (section === 'ouvi') {
        if (!seenOuvi.has(name.toLowerCase())) {
          seenOuvi.add(name.toLowerCase());
          ouvi.push(name);
        }
      } else if (section === 'para-ouvir') {
        if (!seenPara.has(name.toLowerCase())) {
          seenPara.add(name.toLowerCase());
          paraOuvir.push(name);
        }
      }
    }
  }
  return { ouvi, paraOuvir };
}

function parseArtistNote(content: string | null): string[] {
  if (!content) return [];
  const albums: string[] = [];
  const seen = new Set<string>();
  for (const line of splitLines(content)) {
    const m = WIKILINK_BULLET_RE.exec(line);
    if (m) {
      const album = m[1].trim();
      if (album && !seen.has(album.toLowerCase())) {
        seen.add(album.toLowerCase());
        albums.push(album);
      }
    }
  }
  return albums;
}

function parseAlbumNote(content: string | null): {
  date: string;
  artistName: string;
  rating?: number;
  likedSongs: MusicLikedSong[];
} {
  if (!content) {
    return { date: '', artistName: '', likedSongs: [] };
  }
  const lines = splitLines(content);
  let date = '';
  let artistName = '';
  let rating: number | undefined;
  const likedSongs: MusicLikedSong[] = [];
  let inLikedSongs = false;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!inLikedSongs) {
      if (!date && DD_MM_YYYY_RE.test(trimmed)) {
        date = trimmed;
        continue;
      }
      if (!artistName) {
        const artistMatch = STANDALONE_WIKILINK_RE.exec(rawLine);
        if (artistMatch) {
          artistName = artistMatch[1].trim();
          continue;
        }
      }
      if (rating === undefined) {
        const ratingMatch = RATING_LINE_RE.exec(trimmed);
        if (ratingMatch) {
          const parsedVal = Number(ratingMatch[1].replace(',', '.'));
          if (Number.isFinite(parsedVal) && parsedVal >= 0 && parsedVal <= 10) {
            rating = Math.round(parsedVal * 100) / 100;
          }
          continue;
        }
      }
      if (/^liked\s+songs\s*:/i.test(trimmed)) {
        inLikedSongs = true;
        continue;
      }
    } else {
      const plainMatch = PLAIN_BULLET_RE.exec(rawLine);
      if (plainMatch) {
        let rest = plainMatch[1].trim();
        if (!rest) continue;

        let starred = false;
        if (/^(?:★|⭐)\s*/u.test(rest)) {
          starred = true;
          rest = rest.replace(/^(?:★|⭐)\s*/u, '').trim();
        }

        const wikiInner = /^\[\[(.+?)\]\]$/.exec(rest);
        if (wikiInner) {
          const title = wikiInner[1].trim();
          if (title) {
            likedSongs.push({ title, wikilink: true, starred });
          }
        } else if (rest) {
          likedSongs.push({ title: rest, wikilink: false, starred });
        }
      }
    }
  }

  return {
    date,
    artistName,
    ...(rating !== undefined ? { rating } : {}),
    likedSongs,
  };
}

export function formatAlbumMarkdown(input: {
  date: string;
  artistName: string;
  rating?: number;
  likedSongs: MusicLikedSong[];
  lineEnding?: '\r\n' | '\n';
}): string {
  const eol = input.lineEnding ?? '\n';
  const lines: string[] = [input.date, `[[${input.artistName}]]`];
  if (input.rating !== undefined && Number.isFinite(input.rating)) {
    lines.push(`Rating: ${formatRatingNumber(input.rating)}/10`);
  }
  lines.push('', 'Liked Songs:');

  if (input.likedSongs.length === 0) {
    lines.push('- ');
  } else {
    const startLen = lines.length;
    for (const song of input.likedSongs) {
      const clean = sanitizeObsidianName(song.title, 180);
      if (!clean) continue;
      const prefix = song.starred ? '- ★ ' : '- ';
      lines.push(song.wikilink ? `${prefix}[[${clean}]]` : `${prefix}${clean}`);
    }
    if (lines.length === startLen) {
      lines.push('- ');
    }
  }

  return lines.join(eol);
}

export function formatArtistMarkdown(input: {
  albums: string[];
  lineEnding?: '\r\n' | '\n';
  includeTrailingBullet?: boolean;
}): string {
  const eol = input.lineEnding ?? '\n';
  const lines = input.albums.map((a) => `- [[${a}]]`);
  if (input.includeTrailingBullet !== false || lines.length === 0) {
    lines.push('- ');
  }
  return lines.join(eol);
}

function insertBulletBeforeTrailingEmpty(
  lines: string[],
  entryLine: string,
  matchName: string
): string[] {
  const alreadyExists = lines.some((l) => {
    const m = WIKILINK_BULLET_RE.exec(l);
    return m && m[1].trim().toLowerCase() === matchName.toLowerCase();
  });
  if (alreadyExists) return lines;

  // Find trailing empty bullet `- ` or `-` at end of file
  let insertAt = lines.length;
  while (insertAt > 0 && lines[insertAt - 1].trim() === '') {
    insertAt--;
  }
  if (insertAt > 0 && /^-\s*$/.test(lines[insertAt - 1].trim())) {
    insertAt--;
  }
  const next = [...lines];
  next.splice(insertAt, 0, entryLine);
  return next;
}

function updateArtistasIndexContent(
  existing: string | null,
  artistName: string,
  targetStatus: 'ouvi' | 'para-ouvir'
): string {
  const eol = detectLineEnding(existing);
  const rawLines = existing
    ? splitLines(existing)
    : ['### Ouvi', '- ', '', '### Para Ouvir', '- '];

  const ouviIdx = rawLines.findIndex((l) => /^###\s+ouvi\b/i.test(l.trim()));
  const paraIdx = rawLines.findIndex((l) => /^###\s+para\s+ouvir\b/i.test(l.trim()));

  const lines = [...rawLines];
  if (ouviIdx === -1) {
    lines.unshift('### Ouvi', '- ', '');
  }
  if (paraIdx === -1 && !lines.some((l) => /^###\s+para\s+ouvir\b/i.test(l.trim()))) {
    lines.push('', '### Para Ouvir', '- ');
  }

  // Recompute heading indices after any normalization
  const hOuvi = lines.findIndex((l) => /^###\s+ouvi\b/i.test(l.trim()));
  const hPara = lines.findIndex((l) => /^###\s+para\s+ouvir\b/i.test(l.trim()));

  // Extract section ranges cleanly
  const firstHeading = Math.min(hOuvi, hPara);
  const secondHeading = Math.max(hOuvi, hPara);
  const isOuviFirst = hOuvi < hPara;

  const prefix = lines.slice(0, firstHeading);
  const firstSectionLines = lines.slice(firstHeading + 1, secondHeading);
  const secondSectionLines = lines.slice(secondHeading + 1);

  let ouviLines = isOuviFirst ? firstSectionLines : secondSectionLines;
  let paraLines = isOuviFirst ? secondSectionLines : firstSectionLines;

  const isTargetArtist = (line: string) => {
    const m = WIKILINK_BULLET_RE.exec(line);
    return Boolean(m && m[1].trim().toLowerCase() === artistName.toLowerCase());
  };

  if (targetStatus === 'ouvi') {
    paraLines = paraLines.filter((l) => !isTargetArtist(l));
    ouviLines = insertBulletBeforeTrailingEmpty(
      ouviLines,
      `- [[${artistName}]]`,
      artistName
    );
  } else {
    ouviLines = ouviLines.filter((l) => !isTargetArtist(l));
    paraLines = insertBulletBeforeTrailingEmpty(
      paraLines,
      `- [[${artistName}]]`,
      artistName
    );
  }

  const rebuilt = isOuviFirst
    ? [
        ...prefix,
        lines[hOuvi],
        ...ouviLines,
        lines[hPara],
        ...paraLines,
      ]
    : [
        ...prefix,
        lines[hPara],
        ...paraLines,
        lines[hOuvi],
        ...ouviLines,
      ];

  return rebuilt.join(eol);
}

export async function readMusicLibrary(vaultPathRaw: string): Promise<MusicLibraryState> {
  const vaultPath = sanitizeVaultPath(vaultPathRaw) || DEFAULT_MUSIC_VAULT_PATH;
  const isForeignWindowsPath =
    process.platform !== 'win32' && /^[a-zA-Z]:[\\/]/.test(vaultPath);
  if (isForeignWindowsPath) {
    return {
      vaultPath,
      defaultVaultPath: DEFAULT_MUSIC_VAULT_PATH,
      exists: false,
      hasArtistasIndex: false,
      hasAlbunsIndex: false,
      hasArtistasDir: false,
      hasAlbunsDir: false,
      error: `Windows path configured (${vaultPath}). Run Tempo locally on your PC or set an accessible folder path.`,
      artists: [],
      albums: [],
    };
  }
  const resolvedRoot = path.resolve(vaultPath);

  const rootExists = await pathExists(resolvedRoot);
  if (!rootExists) {
    return {
      vaultPath: resolvedRoot,
      defaultVaultPath: DEFAULT_MUSIC_VAULT_PATH,
      exists: false,
      hasArtistasIndex: false,
      hasAlbunsIndex: false,
      hasArtistasDir: false,
      hasAlbunsDir: false,
      error: `Folder not found on this machine: ${resolvedRoot}`,
      artists: [],
      albums: [],
    };
  }

  const artistasIndexPath = assertInsideVaultDir(
    resolvedRoot,
    path.join(resolvedRoot, 'Artistas.md')
  );
  const albunsIndexPath = assertInsideVaultDir(
    resolvedRoot,
    path.join(resolvedRoot, 'Álbuns.md')
  );
  const artistasDir = assertInsideVaultDir(
    resolvedRoot,
    path.join(resolvedRoot, 'Artistas')
  );
  const albunsDir = assertInsideVaultDir(
    resolvedRoot,
    path.join(resolvedRoot, 'Álbuns')
  );

  const [hasArtistasIndex, hasAlbunsIndex, hasArtistasDir, hasAlbunsDir] =
    await Promise.all([
      pathExists(artistasIndexPath),
      pathExists(albunsIndexPath),
      pathExists(artistasDir),
      pathExists(albunsDir),
    ]);

  const [artistasIndexRaw, albunsIndexRaw] = await Promise.all([
    readUtf8IfExists(artistasIndexPath),
    readUtf8IfExists(albunsIndexPath),
  ]);

  const { ouvi, paraOuvir } = parseArtistasIndex(artistasIndexRaw);
  const indexedAlbums = parseAlbunsIndex(albunsIndexRaw);

  // Read directory listings
  const artistFiles = new Map<string, string>();
  if (hasArtistasDir) {
    const entries = await fs.readdir(artistasDir, { withFileTypes: true });
    for (const ent of entries) {
      if (ent.isFile() && ent.name.toLowerCase().endsWith('.md')) {
        const base = ent.name.slice(0, -3);
        artistFiles.set(base.toLowerCase(), ent.name);
      }
    }
  }

  const albumFiles = new Map<string, string>();
  if (hasAlbunsDir) {
    const entries = await fs.readdir(albunsDir, { withFileTypes: true });
    for (const ent of entries) {
      if (ent.isFile() && ent.name.toLowerCase().endsWith('.md')) {
        const base = ent.name.slice(0, -3);
        albumFiles.set(base.toLowerCase(), ent.name);
      }
    }
  }

  // Merge artists from index + directory
  const artistMap = new Map<
    string,
    { name: string; status: MusicArtistStatus; inIndex: boolean }
  >();

  for (const name of ouvi) {
    artistMap.set(name.toLowerCase(), { name, status: 'ouvi', inIndex: true });
  }
  for (const name of paraOuvir) {
    if (!artistMap.has(name.toLowerCase())) {
      artistMap.set(name.toLowerCase(), {
        name,
        status: 'para-ouvir',
        inIndex: true,
      });
    }
  }
  for (const [lowerBase, fileName] of artistFiles.entries()) {
    if (!artistMap.has(lowerBase)) {
      artistMap.set(lowerBase, {
        name: fileName.slice(0, -3),
        status: 'unlisted',
        inIndex: false,
      });
    }
  }

  const artists: MusicArtist[] = await Promise.all(
    Array.from(artistMap.entries()).map(async ([lowerName, meta]) => {
      const fileName = artistFiles.get(lowerName) ?? `${meta.name}.md`;
      const fullPath = assertInsideVaultDir(
        artistasDir,
        path.join(artistasDir, fileName)
      );
      const rawContent = hasArtistasDir ? await readUtf8IfExists(fullPath) : null;
      let updatedAt: string | undefined;
      if (rawContent !== null) {
        try {
          const stat = await fs.stat(fullPath);
          updatedAt = stat.mtime.toISOString();
        } catch {
          // ignore
        }
      }
      return {
        id: meta.name,
        name: meta.name,
        fileName,
        status: meta.status,
        albums: parseArtistNote(rawContent),
        inIndex: meta.inIndex,
        hasFile: rawContent !== null,
        rawContent: rawContent ?? '',
        updatedAt,
      };
    })
  );

  // Merge albums from index + directory
  const albumMap = new Map<string, { title: string; inIndex: boolean }>();
  for (const title of indexedAlbums) {
    albumMap.set(title.toLowerCase(), { title, inIndex: true });
  }
  for (const [lowerBase, fileName] of albumFiles.entries()) {
    if (!albumMap.has(lowerBase)) {
      albumMap.set(lowerBase, { title: fileName.slice(0, -3), inIndex: false });
    }
  }

  const albums: MusicAlbum[] = await Promise.all(
    Array.from(albumMap.entries()).map(async ([lowerTitle, meta]) => {
      const fileName = albumFiles.get(lowerTitle) ?? `${meta.title}.md`;
      const fullPath = assertInsideVaultDir(
        albunsDir,
        path.join(albunsDir, fileName)
      );
      const rawContent = hasAlbunsDir ? await readUtf8IfExists(fullPath) : null;
      const parsed = parseAlbumNote(rawContent);
      let updatedAt: string | undefined;
      if (rawContent !== null) {
        try {
          const stat = await fs.stat(fullPath);
          updatedAt = stat.mtime.toISOString();
        } catch {
          // ignore
        }
      }
      return {
        id: meta.title,
        title: meta.title,
        fileName,
        date: parsed.date,
        artistName: parsed.artistName,
        ...(parsed.rating !== undefined ? { rating: parsed.rating } : {}),
        likedSongs: parsed.likedSongs,
        inIndex: meta.inIndex,
        hasFile: rawContent !== null,
        rawContent: rawContent ?? '',
        updatedAt,
      };
    })
  );

  artists.sort((a, b) => a.name.localeCompare(b.name));
  albums.sort((a, b) => {
    if (a.hasFile !== b.hasFile) return a.hasFile ? -1 : 1;
    if (a.updatedAt && b.updatedAt && a.updatedAt !== b.updatedAt) {
      return b.updatedAt.localeCompare(a.updatedAt);
    }
    return a.title.localeCompare(b.title);
  });

  return {
    vaultPath: resolvedRoot,
    defaultVaultPath: DEFAULT_MUSIC_VAULT_PATH,
    exists: true,
    hasArtistasIndex,
    hasAlbunsIndex,
    hasArtistasDir,
    hasAlbunsDir,
    artists,
    albums,
  };
}

export async function initializeMusicVaultStructure(
  vaultPathRaw: string
): Promise<MusicLibraryState> {
  return withMusicWriteLock(async () => {
    const cleanRoot = sanitizeVaultPath(vaultPathRaw);
    if (!cleanRoot) {
      throw new Error('Valid Music folder path is required');
    }
    const resolvedRoot = path.resolve(cleanRoot);
    await fs.mkdir(resolvedRoot, { recursive: true });

    const artistasDir = assertInsideVaultDir(
      resolvedRoot,
      path.join(resolvedRoot, 'Artistas')
    );
    const albunsDir = assertInsideVaultDir(
      resolvedRoot,
      path.join(resolvedRoot, 'Álbuns')
    );
    const artistasIndex = assertInsideVaultDir(
      resolvedRoot,
      path.join(resolvedRoot, 'Artistas.md')
    );
    const albunsIndex = assertInsideVaultDir(
      resolvedRoot,
      path.join(resolvedRoot, 'Álbuns.md')
    );

    await fs.mkdir(artistasDir, { recursive: true });
    await fs.mkdir(albunsDir, { recursive: true });

    if (!(await pathExists(artistasIndex))) {
      await atomicWriteUtf8(artistasIndex, '### Ouvi\n- \n\n### Para Ouvir\n- \n');
    }
    if (!(await pathExists(albunsIndex))) {
      await atomicWriteUtf8(albunsIndex, '- \n');
    }

    return readMusicLibrary(resolvedRoot);
  });
}

export interface SaveAlbumInput {
  vaultPath: string;
  title: string;
  originalTitle?: string;
  artistName: string;
  date: string;
  rating?: number | string | null;
  likedSongs: MusicLikedSong[];
}

export async function saveAlbumToVault(
  input: SaveAlbumInput
): Promise<MusicLibraryState> {
  return withMusicWriteLock(async () => {
    const cleanRoot = sanitizeVaultPath(input.vaultPath);
    if (!cleanRoot) {
      throw new Error('Music folder path is invalid');
    }
    const resolvedRoot = path.resolve(cleanRoot);
    if (!(await pathExists(resolvedRoot))) {
      throw new Error(`Music folder does not exist: ${resolvedRoot}`);
    }

    const title = sanitizeObsidianName(input.title, 140);
    if (!title) {
      throw new Error('Album title is required');
    }
    const safeAlbumBase = toSafeMarkdownBaseName(title);

    const artistName = sanitizeObsidianName(input.artistName, 140);
    if (!artistName) {
      throw new Error('Artist name is required');
    }
    const safeArtistBase = toSafeMarkdownBaseName(artistName);

    const date = isValidDisplayDate(input.date)
      ? input.date.trim()
      : formatTodayDisplayDate();

    const rating = normalizeAlbumRating(input.rating);

    const likedSongs: MusicLikedSong[] = [];
    for (const rawSong of (input.likedSongs ?? []).slice(0, 200)) {
      if (!rawSong || typeof rawSong !== 'object') continue;
      const songTitle = sanitizeObsidianName(rawSong.title, 180);
      if (!songTitle) continue;
      likedSongs.push({
        title: songTitle,
        wikilink: Boolean(rawSong.wikilink),
        starred: Boolean(rawSong.starred),
      });
    }

    const artistasDir = assertInsideVaultDir(
      resolvedRoot,
      path.join(resolvedRoot, 'Artistas')
    );
    const albunsDir = assertInsideVaultDir(
      resolvedRoot,
      path.join(resolvedRoot, 'Álbuns')
    );
    await fs.mkdir(artistasDir, { recursive: true });
    await fs.mkdir(albunsDir, { recursive: true });

    // 1. Write Álbuns/<Album>.md
    const albumFilePath = assertInsideVaultDir(
      albunsDir,
      path.join(albunsDir, `${safeAlbumBase}.md`)
    );
    const existingAlbumRaw = await readUtf8IfExists(albumFilePath);
    const albumMarkdown = formatAlbumMarkdown({
      date,
      artistName,
      rating,
      likedSongs,
      lineEnding: detectLineEnding(existingAlbumRaw),
    });
    await atomicWriteUtf8(albumFilePath, albumMarkdown);

    // Handle album rename cleanup if originalTitle changed
    if (
      input.originalTitle &&
      sanitizeObsidianName(input.originalTitle, 140).toLowerCase() !==
        safeAlbumBase.toLowerCase()
    ) {
      const oldBase = toSafeMarkdownBaseName(
        sanitizeObsidianName(input.originalTitle, 140)
      );
      const oldPath = assertInsideVaultDir(
        albunsDir,
        path.join(albunsDir, `${oldBase}.md`)
      );
      if (await pathExists(oldPath)) {
        await fs.unlink(oldPath);
      }
    }

    // 2. Update Álbuns.md index
    const albunsIndexPath = assertInsideVaultDir(
      resolvedRoot,
      path.join(resolvedRoot, 'Álbuns.md')
    );
    const albunsIndexRaw = await readUtf8IfExists(albunsIndexPath);
    const albunsEol = detectLineEnding(albunsIndexRaw);
    const existingAlbumLines = albunsIndexRaw ? splitLines(albunsIndexRaw) : ['- '];
    const updatedAlbumLines = insertBulletBeforeTrailingEmpty(
      existingAlbumLines,
      `- [[${safeAlbumBase}]]`,
      safeAlbumBase
    );
    await atomicWriteUtf8(albunsIndexPath, updatedAlbumLines.join(albunsEol));

    // 3. Create or update Artistas/<Artist>.md
    const artistFilePath = assertInsideVaultDir(
      artistasDir,
      path.join(artistasDir, `${safeArtistBase}.md`)
    );
    const existingArtistRaw = await readUtf8IfExists(artistFilePath);
    const artistEol = detectLineEnding(existingArtistRaw);
    const existingArtistLines = existingArtistRaw
      ? splitLines(existingArtistRaw)
      : ['- '];
    const updatedArtistLines = insertBulletBeforeTrailingEmpty(
      existingArtistLines,
      `- [[${safeAlbumBase}]]`,
      safeAlbumBase
    );
    await atomicWriteUtf8(artistFilePath, updatedArtistLines.join(artistEol));

    // 4. Update Artistas.md -> ensure under ### Ouvi (and promote from ### Para Ouvir)
    const artistasIndexPath = assertInsideVaultDir(
      resolvedRoot,
      path.join(resolvedRoot, 'Artistas.md')
    );
    const artistasIndexRaw = await readUtf8IfExists(artistasIndexPath);
    const nextArtistasIndex = updateArtistasIndexContent(
      artistasIndexRaw,
      safeArtistBase,
      'ouvi'
    );
    await atomicWriteUtf8(artistasIndexPath, nextArtistasIndex);

    return readMusicLibrary(resolvedRoot);
  });
}

export interface SaveArtistInput {
  vaultPath: string;
  name: string;
  status: 'ouvi' | 'para-ouvir';
  albums: string[];
  createFile?: boolean;
}

export async function saveArtistToVault(
  input: SaveArtistInput
): Promise<MusicLibraryState> {
  return withMusicWriteLock(async () => {
    const cleanRoot = sanitizeVaultPath(input.vaultPath);
    if (!cleanRoot) {
      throw new Error('Music folder path is invalid');
    }
    const resolvedRoot = path.resolve(cleanRoot);
    if (!(await pathExists(resolvedRoot))) {
      throw new Error(`Music folder does not exist: ${resolvedRoot}`);
    }

    const name = sanitizeObsidianName(input.name, 140);
    if (!name) {
      throw new Error('Artist name is required');
    }
    const safeArtistBase = toSafeMarkdownBaseName(name);
    const status: 'ouvi' | 'para-ouvir' =
      input.status === 'para-ouvir' ? 'para-ouvir' : 'ouvi';

    const cleanAlbums: string[] = [];
    const seen = new Set<string>();
    for (const rawAlbum of (input.albums ?? []).slice(0, 200)) {
      const clean = sanitizeObsidianName(rawAlbum, 140);
      if (clean && !seen.has(clean.toLowerCase())) {
        seen.add(clean.toLowerCase());
        cleanAlbums.push(clean);
      }
    }

    const artistasDir = assertInsideVaultDir(
      resolvedRoot,
      path.join(resolvedRoot, 'Artistas')
    );
    await fs.mkdir(artistasDir, { recursive: true });

    const artistFilePath = assertInsideVaultDir(
      artistasDir,
      path.join(artistasDir, `${safeArtistBase}.md`)
    );
    const existingArtistRaw = await readUtf8IfExists(artistFilePath);

    // Create/update Artistas/<Artist>.md when albums are provided or file already exists or explicitly requested
    if (
      cleanAlbums.length > 0 ||
      existingArtistRaw !== null ||
      input.createFile !== false
    ) {
      const content = formatArtistMarkdown({
        albums: cleanAlbums,
        lineEnding: detectLineEnding(existingArtistRaw),
      });
      await atomicWriteUtf8(artistFilePath, content);
    }

    // Update Artistas.md section
    const artistasIndexPath = assertInsideVaultDir(
      resolvedRoot,
      path.join(resolvedRoot, 'Artistas.md')
    );
    const artistasIndexRaw = await readUtf8IfExists(artistasIndexPath);
    const nextArtistasIndex = updateArtistasIndexContent(
      artistasIndexRaw,
      safeArtistBase,
      status
    );
    await atomicWriteUtf8(artistasIndexPath, nextArtistasIndex);

    return readMusicLibrary(resolvedRoot);
  });
}

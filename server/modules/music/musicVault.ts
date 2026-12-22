import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type {
  MusicAlbum,
  MusicArtist,
  MusicArtistStatus,
  MusicLibraryState,
  MusicLikedSong,
} from '../../../src/shared/types/index.ts';

export const DEFAULT_MUSIC_VAULT_PATH =
  'C:\\Users\\YourName\\Documents\\Obsidian\\Music';

const INVALID_FILENAME_CHARS_RE = /[<>:"/\\|?*\x00-\x1F]/g;
const DD_MM_YYYY_RE = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/;
const ISO_YYYY_MM_DD_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MM_YYYY_RE = /^(\d{1,2})\/(\d{4})$/;
const YYYY_RE = /^(\d{4})$/;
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

function isValidCalendarParts(day: number, month: number, year: number): boolean {
  if (year < 1000 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const d = new Date(Date.UTC(year, month - 1, day));
  return (
    d.getUTCFullYear() === year &&
    d.getUTCMonth() === month - 1 &&
    d.getUTCDate() === day
  );
}

export function parseNormalizedReleaseDate(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return '';

  const dmy = DD_MM_YYYY_RE.exec(trimmed);
  if (dmy) {
    const day = Number(dmy[1]);
    const month = Number(dmy[2]);
    const year = Number(dmy[3]);
    if (!isValidCalendarParts(day, month, year)) return null;
    return `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year}`;
  }

  const iso = ISO_YYYY_MM_DD_RE.exec(trimmed);
  if (iso) {
    const year = Number(iso[1]);
    const month = Number(iso[2]);
    const day = Number(iso[3]);
    if (!isValidCalendarParts(day, month, year)) return null;
    return `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year}`;
  }

  const my = MM_YYYY_RE.exec(trimmed);
  if (my) {
    const month = Number(my[1]);
    const year = Number(my[2]);
    if (month < 1 || month > 12 || year < 1000 || year > 2100) return null;
    return `${String(month).padStart(2, '0')}/${year}`;
  }

  const y = YYYY_RE.exec(trimmed);
  if (y) {
    const year = Number(y[1]);
    if (year < 1800 || year > 2100) return null;
    return String(year);
  }

  return null;
}

export function isValidDisplayDate(raw: unknown): raw is string {
  const parsed = parseNormalizedReleaseDate(raw);
  return parsed !== null && parsed.length > 0;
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

function parseAlbumsIndex(content: string | null): string[] {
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

const LISTENED_HEADING_RE = /^###\s+(listened|ouvi)\b/i;
const TO_LISTEN_HEADING_RE = /^###\s+(to\s+listen|para\s+ouvir)\b/i;

function parseArtistsIndex(content: string | null): {
  listened: string[];
  toListen: string[];
} {
  if (!content) return { listened: [], toListen: [] };
  const listened: string[] = [];
  const toListen: string[] = [];
  const seenListened = new Set<string>();
  const seenToListen = new Set<string>();

  let section: 'none' | 'listened' | 'to-listen' = 'none';
  for (const rawLine of splitLines(content)) {
    const line = rawLine.trim();
    if (LISTENED_HEADING_RE.test(line)) {
      section = 'listened';
      continue;
    }
    if (TO_LISTEN_HEADING_RE.test(line)) {
      section = 'to-listen';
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
      if (section === 'listened') {
        if (!seenListened.has(name.toLowerCase())) {
          seenListened.add(name.toLowerCase());
          listened.push(name);
        }
      } else if (section === 'to-listen') {
        if (!seenToListen.has(name.toLowerCase())) {
          seenToListen.add(name.toLowerCase());
          toListen.push(name);
        }
      }
    }
  }
  return { listened, toListen };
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

const EXPLICIT_RELEASE_LINE_RE = /^(?:release\s*date|released|release|year)\s*:\s*(.+)$/i;
const NON_RELEASE_DATE_LINE_RE =
  /^(?:created|added|logged|listened|updated|modified|saved|imported|date\s*added|date\s*created)\s*(?:at|on|date)?\s*:\s*(.+)$/i;
const EXPLICIT_ARTIST_LINE_RE = /^artist\s*:\s*\[\[(.+?)\]\]\s*$/i;

const FRONTMATTER_RELEASE_KEYS = new Set([
  'release_date',
  'release-date',
  'released',
  'release',
  'releasedate',
  'album_date',
  'year',
]);

const FRONTMATTER_NON_RELEASE_KEYS = new Set([
  'created',
  'created_at',
  'created-at',
  'updated',
  'updated_at',
  'updated-at',
  'added',
  'added_at',
  'logged',
  'listened',
  'date_created',
  'date_added',
]);

function stripYamlQuotes(raw: string): string {
  const trimmed = raw.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"') && trimmed.length >= 2) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'") && trimmed.length >= 2)
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

function splitFrontmatter(lines: string[]): {
  frontmatterLines: string[];
  bodyLines: string[];
  hasFrontmatter: boolean;
} {
  if (lines.length >= 3 && lines[0].trim() === '---') {
    for (let i = 1; i < lines.length; i++) {
      const trimmed = lines[i].trim();
      if (trimmed === '---' || trimmed === '...') {
        return {
          frontmatterLines: lines.slice(1, i),
          bodyLines: lines.slice(i + 1),
          hasFrontmatter: true,
        };
      }
    }
  }
  return {
    frontmatterLines: [],
    bodyLines: lines,
    hasFrontmatter: false,
  };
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
  const { frontmatterLines, bodyLines } = splitFrontmatter(lines);

  let explicitFrontmatterDate = '';
  let frontmatterArtist = '';
  let frontmatterRating: number | undefined;

  for (const fmLine of frontmatterLines) {
    const kv = /^([A-Za-z0-9_-]+)\s*:\s*(.*)$/.exec(fmLine.trim());
    if (!kv) continue;
    const key = kv[1].toLowerCase();
    const val = stripYamlQuotes(kv[2]);
    if (!val) continue;

    if (FRONTMATTER_NON_RELEASE_KEYS.has(key) || key === 'date') {
      continue;
    }
    if (FRONTMATTER_RELEASE_KEYS.has(key)) {
      if (!explicitFrontmatterDate) {
        const parsed = parseNormalizedReleaseDate(val);
        if (parsed) explicitFrontmatterDate = parsed;
      }
      continue;
    }
    if (key === 'artist' && !frontmatterArtist) {
      const wiki = /^\[\[(.+?)\]\]$/.exec(val);
      frontmatterArtist = (wiki ? wiki[1] : val).trim();
      continue;
    }
    if (key === 'rating' && frontmatterRating === undefined) {
      const parsedVal = Number(val.replace(/\/\s*10$/i, '').replace(',', '.').trim());
      if (Number.isFinite(parsedVal) && parsedVal >= 0 && parsedVal <= 10) {
        frontmatterRating = Math.round(parsedVal * 100) / 100;
      }
    }
  }

  let explicitBodyDate = '';
  let bareBodyDate = '';
  let artistName = '';
  let rating: number | undefined;
  const likedSongs: MusicLikedSong[] = [];
  let inLikedSongs = false;
  let inCodeFence = false;

  for (const rawLine of bodyLines) {
    const trimmed = rawLine.trim();
    if (/^```/.test(trimmed)) {
      inCodeFence = !inCodeFence;
      continue;
    }
    if (inCodeFence) continue;

    if (!inLikedSongs) {
      if (/^liked\s+songs\s*:/i.test(trimmed)) {
        inLikedSongs = true;
        continue;
      }

      if (NON_RELEASE_DATE_LINE_RE.test(trimmed)) {
        continue;
      }

      const explicitMatch = EXPLICIT_RELEASE_LINE_RE.exec(trimmed);
      if (explicitMatch) {
        if (!explicitBodyDate) {
          const parsedExplicit = parseNormalizedReleaseDate(
            stripYamlQuotes(explicitMatch[1])
          );
          if (parsedExplicit) {
            explicitBodyDate = parsedExplicit;
          }
        }
        continue;
      }

      if (!bareBodyDate) {
        const parsedBare = parseNormalizedReleaseDate(trimmed);
        if (parsedBare) {
          bareBodyDate = parsedBare;
          continue;
        }
      }

      if (!artistName) {
        const explicitArtistMatch = EXPLICIT_ARTIST_LINE_RE.exec(trimmed);
        if (explicitArtistMatch) {
          artistName = explicitArtistMatch[1].trim();
          continue;
        }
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
    } else {
      if (/^#{1,6}\s+/.test(trimmed)) {
        inLikedSongs = false;
        continue;
      }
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

  const resolvedDate = explicitBodyDate || explicitFrontmatterDate || bareBodyDate || '';
  const resolvedArtist = artistName || frontmatterArtist;
  const resolvedRating = rating !== undefined ? rating : frontmatterRating;

  return {
    date: resolvedDate,
    artistName: resolvedArtist,
    ...(resolvedRating !== undefined ? { rating: resolvedRating } : {}),
    likedSongs,
  };
}

function formatLikedSongLines(likedSongs: MusicLikedSong[]): string[] {
  const lines: string[] = [];
  for (const song of likedSongs) {
    const clean = sanitizeObsidianName(song.title, 180);
    if (!clean) continue;
    const prefix = song.starred ? '- ★ ' : '- ';
    lines.push(song.wikilink ? `${prefix}[[${clean}]]` : `${prefix}${clean}`);
  }
  if (lines.length === 0) {
    lines.push('- ');
  }
  return lines;
}

export function formatAlbumMarkdown(input: {
  date: string;
  artistName: string;
  rating?: number;
  likedSongs: MusicLikedSong[];
  lineEnding?: '\r\n' | '\n';
}): string {
  const eol = input.lineEnding ?? '\n';
  const lines: string[] = [];
  if (input.date.trim()) {
    lines.push(input.date.trim());
  }
  lines.push(`[[${input.artistName}]]`);
  if (input.rating !== undefined && Number.isFinite(input.rating)) {
    lines.push(`Rating: ${formatRatingNumber(input.rating)}/10`);
  }
  lines.push('', 'Liked Songs:', ...formatLikedSongLines(input.likedSongs));

  return lines.join(eol);
}

function mergeAlbumMarkdown(
  existingRaw: string | null,
  input: {
    date: string;
    artistName: string;
    rating?: number;
    likedSongs: MusicLikedSong[];
    lineEnding?: '\r\n' | '\n';
  }
): string {
  if (!existingRaw || !existingRaw.trim()) {
    return formatAlbumMarkdown(input);
  }

  const eol = input.lineEnding ?? detectLineEnding(existingRaw);
  const allLines = splitLines(existingRaw);
  const { frontmatterLines, bodyLines, hasFrontmatter } = splitFrontmatter(allLines);
  const cleanDate = input.date.trim();
  const formattedRatingLine =
    input.rating !== undefined && Number.isFinite(input.rating)
      ? `Rating: ${formatRatingNumber(input.rating)}/10`
      : null;

  // Update existing explicit release keys in YAML frontmatter if present (preserving created/date properties)
  let updatedFmReleaseKey = false;
  const nextFrontmatter = frontmatterLines.map((fmLine) => {
    const kv = /^([A-Za-z0-9_-]+)(\s*:\s*)(.*)$/.exec(fmLine);
    if (!kv) return fmLine;
    const keyLower = kv[1].toLowerCase();
    if (FRONTMATTER_RELEASE_KEYS.has(keyLower) && !updatedFmReleaseKey) {
      updatedFmReleaseKey = true;
      return `${kv[1]}${kv[2]}${cleanDate}`;
    }
    return fmLine;
  });

  // Update body lines before `Liked Songs:` while preserving custom notes/properties
  let likedHeaderIdx = -1;
  let inCodeFence = false;
  for (let i = 0; i < bodyLines.length; i++) {
    const t = bodyLines[i].trim();
    if (/^```/.test(t)) {
      inCodeFence = !inCodeFence;
      continue;
    }
    if (!inCodeFence && /^liked\s+songs\s*:/i.test(t)) {
      likedHeaderIdx = i;
      break;
    }
  }

  const headLines = likedHeaderIdx >= 0 ? bodyLines.slice(0, likedHeaderIdx) : [...bodyLines];
  let tailAfterLikedHeader: string[] = [];
  if (likedHeaderIdx >= 0) {
    let endOfBullets = likedHeaderIdx + 1;
    while (endOfBullets < bodyLines.length) {
      const line = bodyLines[endOfBullets];
      const trimmed = line.trim();
      if (trimmed === '' || PLAIN_BULLET_RE.test(line)) {
        endOfBullets++;
      } else {
        break;
      }
    }
    tailAfterLikedHeader = bodyLines.slice(endOfBullets);
  }

  let handledDate = updatedFmReleaseKey;
  let handledArtist = false;
  let handledRating = false;
  const nextHead: string[] = [];

  for (const rawLine of headLines) {
    const trimmed = rawLine.trim();

    if (!NON_RELEASE_DATE_LINE_RE.test(trimmed)) {
      const explicitDateMatch = EXPLICIT_RELEASE_LINE_RE.exec(trimmed);
      if (explicitDateMatch && parseNormalizedReleaseDate(stripYamlQuotes(explicitDateMatch[1]))) {
        if (!handledDate) {
          handledDate = true;
          if (cleanDate) {
            const labelMatch = /^([^:]+:\s*)/.exec(trimmed);
            nextHead.push(`${labelMatch ? labelMatch[1] : 'Release Date: '}${cleanDate}`);
          }
        }
        continue;
      }
      if (parseNormalizedReleaseDate(trimmed)) {
        if (!handledDate) {
          handledDate = true;
          if (cleanDate) {
            nextHead.push(cleanDate);
          }
          continue;
        }
        if (updatedFmReleaseKey) {
          continue;
        }
      }
    }

    if (!handledArtist && (EXPLICIT_ARTIST_LINE_RE.test(trimmed) || STANDALONE_WIKILINK_RE.test(rawLine))) {
      handledArtist = true;
      nextHead.push(
        EXPLICIT_ARTIST_LINE_RE.test(trimmed)
          ? `Artist: [[${input.artistName}]]`
          : `[[${input.artistName}]]`
      );
      continue;
    }

    if (RATING_LINE_RE.test(trimmed)) {
      if (!handledRating) {
        handledRating = true;
        if (formattedRatingLine) {
          nextHead.push(formattedRatingLine);
        }
      }
      continue;
    }

    nextHead.push(rawLine);
  }

  // Insert any missing Tempo fields cleanly at the top of body
  const prependLines: string[] = [];
  if (!handledDate && cleanDate) {
    prependLines.push(cleanDate);
  }
  if (!handledArtist) {
    prependLines.push(`[[${input.artistName}]]`);
  }
  if (!handledRating && formattedRatingLine) {
    prependLines.push(formattedRatingLine);
  }

  const combinedHead =
    prependLines.length > 0 ? [...prependLines, ...nextHead] : nextHead;

  while (combinedHead.length > 0 && combinedHead[combinedHead.length - 1].trim() === '') {
    combinedHead.pop();
  }

  const nextBody: string[] = [
    ...combinedHead,
    '',
    'Liked Songs:',
    ...formatLikedSongLines(input.likedSongs),
  ];

  if (tailAfterLikedHeader.length > 0) {
    nextBody.push('', ...tailAfterLikedHeader);
  }

  const finalLines = hasFrontmatter
    ? ['---', ...nextFrontmatter, '---', ...nextBody]
    : nextBody;

  return finalLines.join(eol);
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

function updateArtistsIndexContent(
  existing: string | null,
  artistName: string,
  targetStatus: 'listened' | 'to-listen'
): string {
  const eol = detectLineEnding(existing);
  const rawLines = existing
    ? splitLines(existing)
    : ['### Listened', '- ', '', '### To Listen', '- '];

  const listenedIdx = rawLines.findIndex((l) => LISTENED_HEADING_RE.test(l.trim()));
  const toListenIdx = rawLines.findIndex((l) => TO_LISTEN_HEADING_RE.test(l.trim()));

  const lines = [...rawLines];
  if (listenedIdx === -1) {
    lines.unshift('### Listened', '- ', '');
  }
  if (
    toListenIdx === -1 &&
    !lines.some((l) => TO_LISTEN_HEADING_RE.test(l.trim()))
  ) {
    lines.push('', '### To Listen', '- ');
  }

  // Recompute heading indices after any normalization
  const hListened = lines.findIndex((l) => LISTENED_HEADING_RE.test(l.trim()));
  const hToListen = lines.findIndex((l) => TO_LISTEN_HEADING_RE.test(l.trim()));

  // Extract section ranges cleanly
  const firstHeading = Math.min(hListened, hToListen);
  const secondHeading = Math.max(hListened, hToListen);
  const isListenedFirst = hListened < hToListen;

  const prefix = lines.slice(0, firstHeading);
  const firstSectionLines = lines.slice(firstHeading + 1, secondHeading);
  const secondSectionLines = lines.slice(secondHeading + 1);

  let listenedLines = isListenedFirst ? firstSectionLines : secondSectionLines;
  let toListenLines = isListenedFirst ? secondSectionLines : firstSectionLines;

  const isTargetArtist = (line: string) => {
    const m = WIKILINK_BULLET_RE.exec(line);
    return Boolean(m && m[1].trim().toLowerCase() === artistName.toLowerCase());
  };

  if (targetStatus === 'listened') {
    toListenLines = toListenLines.filter((l) => !isTargetArtist(l));
    listenedLines = insertBulletBeforeTrailingEmpty(
      listenedLines,
      `- [[${artistName}]]`,
      artistName
    );
  } else {
    listenedLines = listenedLines.filter((l) => !isTargetArtist(l));
    toListenLines = insertBulletBeforeTrailingEmpty(
      toListenLines,
      `- [[${artistName}]]`,
      artistName
    );
  }

  const rebuilt = isListenedFirst
    ? [
        ...prefix,
        lines[hListened],
        ...listenedLines,
        lines[hToListen],
        ...toListenLines,
      ]
    : [
        ...prefix,
        lines[hToListen],
        ...toListenLines,
        lines[hListened],
        ...listenedLines,
      ];

  return rebuilt.join(eol);
}

async function resolveVaultLayout(resolvedRoot: string): Promise<{
  artistsIndexPath: string;
  albumsIndexPath: string;
  artistsDir: string;
  albumsDir: string;
  hasArtistsIndex: boolean;
  hasAlbumsIndex: boolean;
  hasArtistsDir: boolean;
  hasAlbumsDir: boolean;
}> {
  const enArtistsIdx = assertInsideVaultDir(
    resolvedRoot,
    path.join(resolvedRoot, 'Artists.md')
  );
  const legacyArtistsIdx = assertInsideVaultDir(
    resolvedRoot,
    path.join(resolvedRoot, 'Artistas.md')
  );
  const enAlbumsIdx = assertInsideVaultDir(
    resolvedRoot,
    path.join(resolvedRoot, 'Albums.md')
  );
  const legacyAlbumsIdx = assertInsideVaultDir(
    resolvedRoot,
    path.join(resolvedRoot, 'Álbuns.md')
  );
  const enArtistsDir = assertInsideVaultDir(
    resolvedRoot,
    path.join(resolvedRoot, 'Artists')
  );
  const legacyArtistsDir = assertInsideVaultDir(
    resolvedRoot,
    path.join(resolvedRoot, 'Artistas')
  );
  const enAlbumsDir = assertInsideVaultDir(
    resolvedRoot,
    path.join(resolvedRoot, 'Albums')
  );
  const legacyAlbumsDir = assertInsideVaultDir(
    resolvedRoot,
    path.join(resolvedRoot, 'Álbuns')
  );

  const [
    hasEnArtistsIdx,
    hasLegacyArtistsIdx,
    hasEnAlbumsIdx,
    hasLegacyAlbumsIdx,
    hasEnArtistsDir,
    hasLegacyArtistsDir,
    hasEnAlbumsDir,
    hasLegacyAlbumsDir,
  ] = await Promise.all([
    pathExists(enArtistsIdx),
    pathExists(legacyArtistsIdx),
    pathExists(enAlbumsIdx),
    pathExists(legacyAlbumsIdx),
    pathExists(enArtistsDir),
    pathExists(legacyArtistsDir),
    pathExists(enAlbumsDir),
    pathExists(legacyAlbumsDir),
  ]);

  const useLegacyArtistsIdx = !hasEnArtistsIdx && hasLegacyArtistsIdx;
  const useLegacyAlbumsIdx = !hasEnAlbumsIdx && hasLegacyAlbumsIdx;
  const useLegacyArtistsDir = !hasEnArtistsDir && hasLegacyArtistsDir;
  const useLegacyAlbumsDir = !hasEnAlbumsDir && hasLegacyAlbumsDir;

  return {
    artistsIndexPath: useLegacyArtistsIdx ? legacyArtistsIdx : enArtistsIdx,
    albumsIndexPath: useLegacyAlbumsIdx ? legacyAlbumsIdx : enAlbumsIdx,
    artistsDir: useLegacyArtistsDir ? legacyArtistsDir : enArtistsDir,
    albumsDir: useLegacyAlbumsDir ? legacyAlbumsDir : enAlbumsDir,
    hasArtistsIndex: hasEnArtistsIdx || hasLegacyArtistsIdx,
    hasAlbumsIndex: hasEnAlbumsIdx || hasLegacyAlbumsIdx,
    hasArtistsDir: hasEnArtistsDir || hasLegacyArtistsDir,
    hasAlbumsDir: hasEnAlbumsDir || hasLegacyAlbumsDir,
  };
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
      hasArtistsIndex: false,
      hasAlbumsIndex: false,
      hasArtistsDir: false,
      hasAlbumsDir: false,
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
      hasArtistsIndex: false,
      hasAlbumsIndex: false,
      hasArtistsDir: false,
      hasAlbumsDir: false,
      error: `Folder not found on this machine: ${resolvedRoot}`,
      artists: [],
      albums: [],
    };
  }

  const layout = await resolveVaultLayout(resolvedRoot);

  const [artistsIndexRaw, albumsIndexRaw] = await Promise.all([
    readUtf8IfExists(layout.artistsIndexPath),
    readUtf8IfExists(layout.albumsIndexPath),
  ]);

  const { listened, toListen } = parseArtistsIndex(artistsIndexRaw);
  const indexedAlbums = parseAlbumsIndex(albumsIndexRaw);

  // Read directory listings
  const artistFiles = new Map<string, string>();
  if (layout.hasArtistsDir) {
    const entries = await fs.readdir(layout.artistsDir, { withFileTypes: true });
    for (const ent of entries) {
      if (ent.isFile() && ent.name.toLowerCase().endsWith('.md')) {
        const base = ent.name.slice(0, -3);
        artistFiles.set(base.toLowerCase(), ent.name);
      }
    }
  }

  const albumFiles = new Map<string, string>();
  if (layout.hasAlbumsDir) {
    const entries = await fs.readdir(layout.albumsDir, { withFileTypes: true });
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

  for (const name of listened) {
    artistMap.set(name.toLowerCase(), { name, status: 'listened', inIndex: true });
  }
  for (const name of toListen) {
    if (!artistMap.has(name.toLowerCase())) {
      artistMap.set(name.toLowerCase(), {
        name,
        status: 'to-listen',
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
        layout.artistsDir,
        path.join(layout.artistsDir, fileName)
      );
      const rawContent = layout.hasArtistsDir ? await readUtf8IfExists(fullPath) : null;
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
        layout.albumsDir,
        path.join(layout.albumsDir, fileName)
      );
      const rawContent = layout.hasAlbumsDir ? await readUtf8IfExists(fullPath) : null;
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
    hasArtistsIndex: layout.hasArtistsIndex,
    hasAlbumsIndex: layout.hasAlbumsIndex,
    hasArtistsDir: layout.hasArtistsDir,
    hasAlbumsDir: layout.hasAlbumsDir,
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

    const layout = await resolveVaultLayout(resolvedRoot);

    await fs.mkdir(layout.artistsDir, { recursive: true });
    await fs.mkdir(layout.albumsDir, { recursive: true });

    if (!(await pathExists(layout.artistsIndexPath))) {
      await atomicWriteUtf8(
        layout.artistsIndexPath,
        '### Listened\n- \n\n### To Listen\n- \n'
      );
    }
    if (!(await pathExists(layout.albumsIndexPath))) {
      await atomicWriteUtf8(layout.albumsIndexPath, '- \n');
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

    const rawDate = typeof input.date === 'string' ? input.date.trim() : '';
    let date = '';
    if (rawDate) {
      const normalized = parseNormalizedReleaseDate(rawDate);
      if (normalized === null) {
        throw new Error('Release date must be DD/MM/YYYY, MM/YYYY, or YYYY');
      }
      date = normalized;
    }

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

    const layout = await resolveVaultLayout(resolvedRoot);
    await fs.mkdir(layout.artistsDir, { recursive: true });
    await fs.mkdir(layout.albumsDir, { recursive: true });

    // 1. Write Albums/<Album>.md
    const albumFilePath = assertInsideVaultDir(
      layout.albumsDir,
      path.join(layout.albumsDir, `${safeAlbumBase}.md`)
    );
    const existingAlbumRaw = await readUtf8IfExists(albumFilePath);
    const albumMarkdown = mergeAlbumMarkdown(existingAlbumRaw, {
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
        layout.albumsDir,
        path.join(layout.albumsDir, `${oldBase}.md`)
      );
      if (await pathExists(oldPath)) {
        await fs.unlink(oldPath);
      }
    }

    // 2. Update Albums.md index
    const albumsIndexRaw = await readUtf8IfExists(layout.albumsIndexPath);
    const albumsEol = detectLineEnding(albumsIndexRaw);
    const existingAlbumLines = albumsIndexRaw ? splitLines(albumsIndexRaw) : ['- '];
    const updatedAlbumLines = insertBulletBeforeTrailingEmpty(
      existingAlbumLines,
      `- [[${safeAlbumBase}]]`,
      safeAlbumBase
    );
    await atomicWriteUtf8(layout.albumsIndexPath, updatedAlbumLines.join(albumsEol));

    // 3. Create or update Artists/<Artist>.md
    const artistFilePath = assertInsideVaultDir(
      layout.artistsDir,
      path.join(layout.artistsDir, `${safeArtistBase}.md`)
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

    // 4. Update Artists.md -> ensure under ### Listened (and promote from ### To Listen)
    const artistsIndexRaw = await readUtf8IfExists(layout.artistsIndexPath);
    const nextArtistsIndex = updateArtistsIndexContent(
      artistsIndexRaw,
      safeArtistBase,
      'listened'
    );
    await atomicWriteUtf8(layout.artistsIndexPath, nextArtistsIndex);

    return readMusicLibrary(resolvedRoot);
  });
}

export interface SaveArtistInput {
  vaultPath: string;
  name: string;
  status: 'listened' | 'to-listen';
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
    const status: 'listened' | 'to-listen' =
      input.status === 'to-listen' ? 'to-listen' : 'listened';

    const cleanAlbums: string[] = [];
    const seen = new Set<string>();
    for (const rawAlbum of (input.albums ?? []).slice(0, 200)) {
      const clean = sanitizeObsidianName(rawAlbum, 140);
      if (clean && !seen.has(clean.toLowerCase())) {
        seen.add(clean.toLowerCase());
        cleanAlbums.push(clean);
      }
    }

    const layout = await resolveVaultLayout(resolvedRoot);
    await fs.mkdir(layout.artistsDir, { recursive: true });

    const artistFilePath = assertInsideVaultDir(
      layout.artistsDir,
      path.join(layout.artistsDir, `${safeArtistBase}.md`)
    );
    const existingArtistRaw = await readUtf8IfExists(artistFilePath);

    // Create/update Artists/<Artist>.md when albums are provided or file already exists or explicitly requested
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

    // Update Artists.md section
    const artistsIndexRaw = await readUtf8IfExists(layout.artistsIndexPath);
    const nextArtistsIndex = updateArtistsIndexContent(
      artistsIndexRaw,
      safeArtistBase,
      status
    );
    await atomicWriteUtf8(layout.artistsIndexPath, nextArtistsIndex);

    return readMusicLibrary(resolvedRoot);
  });
}

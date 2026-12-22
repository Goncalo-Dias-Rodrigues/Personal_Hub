import type { MusicLibraryState } from '../../../src/shared/types/index.ts';

export const DEFAULT_MUSIC_VAULT_PATH =
  'C:\\Users\\YourName\\Documents\\Obsidian\\Music';

export const COVER_FILENAME_RE = /^cover-[a-f0-9-]+\.(png|jpg|webp|gif)$/i;
export const MAX_COVER_IMAGE_BYTES = 6 * 1024 * 1024;
const INVALID_FILENAME_CHARS_RE = /[<>:"/\\|?*\x00-\x1F]/g;

export function sanitizeObsidianName(raw: unknown, maxLen = 140): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(INVALID_FILENAME_CHARS_RE, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function sanitizeAlbumCoversMap(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {};
  }
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const cleanKey = sanitizeObsidianName(k, 140).toLowerCase();
    if (!cleanKey || typeof v !== 'string') continue;
    const cleanFile = v.trim();
    if (COVER_FILENAME_RE.test(cleanFile)) {
      out[cleanKey] = cleanFile;
    }
  }
  return out;
}

export function detectImageExtensionFromBuffer(
  buf: Buffer
): { ext: 'png' | 'jpg' | 'webp' | 'gif'; mime: string } | null {
  if (
    buf.length >= 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return { ext: 'png', mime: 'image/png' };
  }
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { ext: 'jpg', mime: 'image/jpeg' };
  }
  if (
    buf.length >= 12 &&
    buf.toString('ascii', 0, 4) === 'RIFF' &&
    buf.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return { ext: 'webp', mime: 'image/webp' };
  }
  if (
    buf.length >= 6 &&
    (buf.toString('ascii', 0, 6) === 'GIF87a' || buf.toString('ascii', 0, 6) === 'GIF89a')
  ) {
    return { ext: 'gif', mime: 'image/gif' };
  }
  return null;
}

export function coverMimeFromFilename(fileName: string): string {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg')) return 'image/jpeg';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.gif')) return 'image/gif';
  return 'application/octet-stream';
}

export function attachAlbumCovers(
  library: MusicLibraryState,
  covers?: Record<string, string>
): MusicLibraryState {
  if (!covers) return library;
  return {
    ...library,
    albums: library.albums.map((album) => {
      const fileName = covers[album.title.toLowerCase()];
      return fileName && COVER_FILENAME_RE.test(fileName)
        ? { ...album, coverUrl: `/api/music/covers/${encodeURIComponent(fileName)}` }
        : album;
    }),
  };
}

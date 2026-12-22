import type { MusicLikedSong } from '../../shared/types/index.ts';

export function ddMmYyyyToIso(val: string): string {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(val.trim());
  if (!m) return '';
  return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
}

export function isoToDdMmYyyy(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!m) return '';
  return `${m[3]}/${m[2]}/${m[1]}`;
}

export function releaseDateSortKey(val: string): string {
  const trimmed = val.trim();
  if (!trimmed) return '';
  if (/^\d{4}$/.test(trimmed)) return `${trimmed}-00-00`;
  const my = /^(\d{1,2})\/(\d{4})$/.exec(trimmed);
  if (my) return `${my[2]}-${my[1].padStart(2, '0')}-00`;
  const dmy = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(trimmed);
  if (dmy) return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  return '';
}

export function isValidReleaseDateInput(val: string): boolean {
  const trimmed = val.trim();
  if (!trimmed) return true;
  if (/^\d{4}$/.test(trimmed)) {
    const year = Number(trimmed);
    return year >= 1800 && year <= 2100;
  }
  const my = /^(\d{1,2})\/(\d{4})$/.exec(trimmed);
  if (my) {
    const month = Number(my[1]);
    const year = Number(my[2]);
    return month >= 1 && month <= 12 && year >= 1000 && year <= 2100;
  }
  const dmy = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(trimmed);
  if (dmy) {
    const day = Number(dmy[1]);
    const month = Number(dmy[2]);
    const year = Number(dmy[3]);
    const d = new Date(Date.UTC(year, month - 1, day));
    return (
      year >= 1000 &&
      year <= 2100 &&
      d.getUTCFullYear() === year &&
      d.getUTCMonth() === month - 1 &&
      d.getUTCDate() === day
    );
  }
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (iso) {
    const year = Number(iso[1]);
    const month = Number(iso[2]);
    const day = Number(iso[3]);
    const d = new Date(Date.UTC(year, month - 1, day));
    return (
      year >= 1000 &&
      year <= 2100 &&
      d.getUTCFullYear() === year &&
      d.getUTCMonth() === month - 1 &&
      d.getUTCDate() === day
    );
  }
  return false;
}

export function parseRatingInput(raw: string): number | undefined {
  const trimmed = raw.trim().replace(',', '.');
  if (!trimmed) return undefined;
  const num = Number(trimmed);
  if (!Number.isFinite(num) || num < 0 || num > 10) return undefined;
  return Math.round(num * 100) / 100;
}

export function formatRating(val: number): string {
  const rounded = Math.round(val * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : String(rounded);
}

const ALLOWED_COVER_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
]);
const ALLOWED_COVER_EXT_RE = /\.(png|jpe?g|webp|gif)$/i;
const MAX_COVER_BYTES = 6 * 1024 * 1024;

export function readCoverFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const validType =
      ALLOWED_COVER_TYPES.has(file.type.toLowerCase()) ||
      ALLOWED_COVER_EXT_RE.test(file.name);
    if (!validType) {
      reject(new Error('Please choose a PNG, JPG, WEBP, or GIF image.'));
      return;
    }
    if (file.size > MAX_COVER_BYTES) {
      reject(new Error('Image file must be under 6 MB.'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to read image file.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });
}

export function buildAlbumPreview(
  date: string,
  artistName: string,
  ratingInput: string,
  likedSongs: MusicLikedSong[]
): string {
  const cleanArtist = artistName.trim() || 'Artist Name';
  const cleanDate = date.trim();
  const parsedRating = parseRatingInput(ratingInput);
  const lines: string[] = [];
  if (cleanDate) {
    lines.push(cleanDate);
  }
  lines.push(`[[${cleanArtist}]]`);
  if (parsedRating !== undefined) {
    lines.push(`Rating: ${formatRating(parsedRating)}/10`);
  }
  lines.push('', 'Liked Songs:');
  const validSongs = likedSongs.filter((s) => s.title.trim().length > 0);
  if (validSongs.length === 0) {
    lines.push('- ');
  } else {
    for (const song of validSongs) {
      const clean = song.title.trim();
      const prefix = song.starred ? '- ★ ' : '- ';
      lines.push(song.wikilink ? `${prefix}[[${clean}]]` : `${prefix}${clean}`);
    }
  }
  return lines.join('\n');
}

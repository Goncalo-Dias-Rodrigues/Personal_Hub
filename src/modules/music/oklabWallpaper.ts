import type { MusicAlbum } from '../../shared/types/index.ts';

export type OklabTriple = readonly [number, number, number];

export type WallpaperSelectionMode = 'ten-only' | 'top-rated' | 'all-descending';

export interface WallpaperConfig {
  canvasWidth: number;
  canvasHeight: number;
  maxPerWallpaper: number;
  margin: number;
  backgroundColor: string;
}

export const DEFAULT_WALLPAPER_CONFIG: WallpaperConfig = {
  canvasWidth: 1920,
  canvasHeight: 1080,
  maxPerWallpaper: 144,
  margin: 6,
  backgroundColor: '#000000',
};

export interface SkippedAlbumInfo {
  album: MusicAlbum;
  reason: 'no-cover' | 'load-failed';
}

export interface WallpaperPlacement {
  slotIdx: number;
  row: number;
  col: number;
  album: MusicAlbum;
  avgOklab: OklabTriple;
  targetOklab: OklabTriple;
  targetHex: string;
}

export interface GeneratedWallpaper {
  index: number;
  total: number;
  cols: number;
  rows: number;
  albumCount: number;
  minRating?: number;
  maxRating?: number;
  unratedCount: number;
  dataUrl: string;
  fileName: string;
  placements: WallpaperPlacement[];
  targetGridHex: string[];
  width: number;
  height: number;
}

export interface AlbumPartitionResult {
  included: MusicAlbum[];
  missingCover: SkippedAlbumInfo[];
  chunks: MusicAlbum[][];
}

// ===== OKLAB CONVERSIONS (Bottosson reference matrices) =====

function srgbToLinear(c: number): number {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function linearToSrgb(c: number): number {
  const clamped = c < 0 ? 0 : c > 1 ? 1 : c;
  return clamped <= 0.0031308
    ? 12.92 * clamped
    : 1.055 * Math.pow(clamped, 1 / 2.4) - 0.055;
}

export function rgbToOklab(r: number, g: number, b: number): [number, number, number] {
  const lr = srgbToLinear(r);
  const lg = srgbToLinear(g);
  const lb = srgbToLinear(b);

  const l = 0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb;
  const m = 0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb;
  const s = 0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb;

  const l_ = Math.cbrt(l > 0 ? l : 0);
  const m_ = Math.cbrt(m > 0 ? m : 0);
  const s_ = Math.cbrt(s > 0 ? s : 0);

  return [
    0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_,
    1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_,
    0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_,
  ];
}

export function oklabToRgb(L: number, a: number, b: number): [number, number, number] {
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.291485548 * b;

  const l = l_ * l_ * l_;
  const m = m_ * m_ * m_;
  const s = s_ * s_ * s_;

  const lr = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
  const lg = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
  const lb = -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s;

  const r = Math.min(1, Math.max(0, linearToSrgb(lr)));
  const g = Math.min(1, Math.max(0, linearToSrgb(lg)));
  const bl = Math.min(1, Math.max(0, linearToSrgb(lb)));
  return [r, g, bl];
}

export function oklabToHex(L: number, a: number, b: number): string {
  const [r, g, bl] = oklabToRgb(L, a, b);
  const toHex = (v: number) =>
    Math.round(v * 255)
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(bl)}`;
}

// ===== GRID & RADIAL TARGET COLOR GENERATION (MODE 7) =====

export function calculateGrid(n: number, width: number, height: number): { cols: number; rows: number } {
  if (n <= 0) return { cols: 0, rows: 0 };
  const ratio = width / height;
  const cols = Math.max(1, Math.round(Math.sqrt(n * ratio)));
  const rows = Math.max(1, Math.ceil(n / cols));
  return { cols, rows };
}

export function buildMode7RadialTargets(
  cols: number,
  rows: number
): { slotTargets: OklabTriple[]; targetGridHex: string[] } {
  const numSlots = cols * rows;
  const slotTargets: OklabTriple[] = new Array(numSlots);
  const targetGridHex: string[] = new Array(numSlots);

  const centerCol = (cols - 1) / 2;
  const centerRow = (rows - 1) / 2;
  const maxDist = Math.sqrt(centerCol * centerCol + centerRow * centerRow);

  const WHITE_ZONE = 0.18;
  const COLOR_ZONE = 0.55;
  const BASE_MAX_CHROMA = 0.22;

  for (let i = 0; i < numSlots; i++) {
    const r = Math.floor(i / cols);
    const c = i % cols;

    const dx = c - centerCol;
    const dy = r - centerRow;
    const dist = Math.sqrt(dx * dx + dy * dy);
    const normDist = maxDist !== 0 ? dist / maxDist : 0;

    const angle = Math.atan2(dy, dx);
    const hue = (angle + Math.PI) / (2 * Math.PI);
    const hRad = hue * 2 * Math.PI;

    let L: number;
    let chroma: number;

    if (normDist <= WHITE_ZONE) {
      const t = normDist / WHITE_ZONE;
      const tSmooth = Math.pow(t, 0.6);
      L = 1.0 - 0.15 * tSmooth;
      chroma = BASE_MAX_CHROMA * tSmooth;
    } else if (normDist <= COLOR_ZONE) {
      const t = (normDist - WHITE_ZONE) / (COLOR_ZONE - WHITE_ZONE);
      const tSmooth = Math.pow(t, 0.8);
      L = 0.85 - 0.30 * tSmooth;
      chroma = BASE_MAX_CHROMA * (1.0 - 0.25 * tSmooth);
    } else {
      const t = (normDist - COLOR_ZONE) / (1.0 - COLOR_ZONE);
      const tSmooth = Math.pow(t, 1.0);
      L = 0.55 * (1.0 - tSmooth);
      const outerMaxChroma = BASE_MAX_CHROMA * (1.0 - 0.25);
      chroma = outerMaxChroma * (1.0 - tSmooth);
    }

    const aVal = chroma * Math.cos(hRad);
    const bVal = chroma * Math.sin(hRad);
    slotTargets[i] = [L, aVal, bVal];
    targetGridHex[i] = oklabToHex(L, aVal, bVal);
  }

  return { slotTargets, targetGridHex };
}

// ===== OPTIMAL ASSIGNMENT (Exact Rectangular Hungarian / Kuhn-Munkres) =====

/**
 * Finds the minimum-cost assignment of n rows to m columns (requires n <= m).
 * Returns an array `assignment` of length n where `assignment[i]` is the
 * matched column index for row i.
 */
export function solveLinearSumAssignment(
  costMatrix: Float64Array[],
  n: number,
  m: number
): number[] {
  if (n === 0 || m === 0) return [];
  const u = new Float64Array(n + 1);
  const v = new Float64Array(m + 1);
  const p = new Int32Array(m + 1);
  const way = new Int32Array(m + 1);

  for (let i = 1; i <= n; i++) {
    p[0] = i;
    let j0 = 0;
    const minv = new Float64Array(m + 1);
    minv.fill(Infinity);
    const used = new Uint8Array(m + 1);

    do {
      used[j0] = 1;
      const i0 = p[j0];
      let delta = Infinity;
      let j1 = 0;
      const curRow = costMatrix[i0 - 1];

      for (let j = 1; j <= m; j++) {
        if (!used[j]) {
          const cur = curRow[j - 1] - u[i0] - v[j];
          if (cur < minv[j]) {
            minv[j] = cur;
            way[j] = j0;
          }
          if (minv[j] < delta) {
            delta = minv[j];
            j1 = j;
          }
        }
      }

      for (let j = 0; j <= m; j++) {
        if (used[j]) {
          u[p[j]] += delta;
          v[j] -= delta;
        } else {
          minv[j] -= delta;
        }
      }

      j0 = j1;
    } while (p[j0] !== 0);

    do {
      const j1 = way[j0];
      p[j0] = p[j1];
      j0 = j1;
    } while (j0 !== 0);
  }

  const assignment = new Array<number>(n);
  for (let j = 1; j <= m; j++) {
    if (p[j] !== 0) {
      assignment[p[j] - 1] = j - 1;
    }
  }
  return assignment;
}

// ===== ALBUM SORTING & PARTITIONING =====

function starredCount(album: MusicAlbum): number {
  return album.likedSongs.filter((s) => s.starred).length;
}

export function sortAlbumsByRatingDesc(albums: MusicAlbum[]): MusicAlbum[] {
  return [...albums].sort((a, b) => {
    const ar = a.rating ?? -1;
    const br = b.rating ?? -1;
    if (br !== ar) return br - ar;
    const ds = starredCount(b) - starredCount(a);
    if (ds !== 0) return ds;
    return a.title.localeCompare(b.title);
  });
}

export function isTenOutOfTen(album: MusicAlbum): boolean {
  return album.rating !== undefined && Math.abs(album.rating - 10) < 1e-6;
}

function chunkArray<T>(items: T[], size: number): T[][] {
  if (size <= 0) return items.length > 0 ? [items] : [];
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

export function partitionAlbumsForMode(
  allAlbums: MusicAlbum[],
  mode: WallpaperSelectionMode,
  maxPerWallpaper: number
): AlbumPartitionResult {
  const safeCap = Math.max(1, Math.floor(maxPerWallpaper));
  let candidates: MusicAlbum[];

  if (mode === 'ten-only') {
    candidates = sortAlbumsByRatingDesc(allAlbums.filter(isTenOutOfTen));
  } else if (mode === 'top-rated') {
    candidates = sortAlbumsByRatingDesc(
      allAlbums.filter((a) => a.rating !== undefined)
    );
  } else {
    candidates = sortAlbumsByRatingDesc(allAlbums);
  }

  const withCover: MusicAlbum[] = [];
  const missingCover: SkippedAlbumInfo[] = [];

  for (const album of candidates) {
    if (album.coverUrl && album.coverUrl.trim().length > 0) {
      withCover.push(album);
    } else {
      missingCover.push({ album, reason: 'no-cover' });
    }
  }

  const included =
    mode === 'top-rated' ? withCover.slice(0, safeCap) : withCover;

  const chunks =
    mode === 'top-rated'
      ? included.length > 0
        ? [included]
        : []
      : chunkArray(included, safeCap);

  return {
    included,
    missingCover,
    chunks,
  };
}

// ===== IMAGE LOADING & PERCEPTUAL AVERAGE COLOR =====

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load cover: ${url}`));
    img.src = url;
  });
}

function computeAverageOklab(img: HTMLImageElement, backgroundColor: string): OklabTriple {
  const sampleSize = 64;
  const canvas = document.createElement('canvas');
  canvas.width = sampleSize;
  canvas.height = sampleSize;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return [0, 0, 0];

  ctx.fillStyle = backgroundColor;
  ctx.fillRect(0, 0, sampleSize, sampleSize);

  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  if (iw <= 0 || ih <= 0) return [0, 0, 0];

  // Center-crop square sample to match tile rendering
  const side = Math.min(iw, ih);
  const sx = (iw - side) / 2;
  const sy = (ih - side) / 2;
  ctx.drawImage(img, sx, sy, side, side, 0, 0, sampleSize, sampleSize);

  const { data } = ctx.getImageData(0, 0, sampleSize, sampleSize);
  let sumL = 0;
  let sumA = 0;
  let sumB = 0;
  const totalPixels = sampleSize * sampleSize;

  for (let i = 0; i < data.length; i += 4) {
    const lr = srgbToLinear(data[i] / 255);
    const lg = srgbToLinear(data[i + 1] / 255);
    const lb = srgbToLinear(data[i + 2] / 255);

    const l = 0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb;
    const m = 0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb;
    const s = 0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb;

    const l_ = Math.cbrt(l > 0 ? l : 0);
    const m_ = Math.cbrt(m > 0 ? m : 0);
    const s_ = Math.cbrt(s > 0 ? s : 0);

    sumL += 0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_;
    sumA += 1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_;
    sumB += 0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_;
  }

  return [sumL / totalPixels, sumA / totalPixels, sumB / totalPixels];
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dx: number,
  dy: number,
  size: number
) {
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  const side = Math.min(iw, ih);
  const sx = (iw - side) / 2;
  const sy = (ih - side) / 2;
  ctx.drawImage(img, sx, sy, side, side, dx, dy, size, size);
}

function sanitizeFileSegment(val: string): string {
  return val
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function formatRatingSummary(albums: MusicAlbum[]): {
  minRating?: number;
  maxRating?: number;
  unratedCount: number;
} {
  let minRating: number | undefined;
  let maxRating: number | undefined;
  let unratedCount = 0;

  for (const album of albums) {
    if (album.rating === undefined) {
      unratedCount++;
      continue;
    }
    if (minRating === undefined || album.rating < minRating) {
      minRating = album.rating;
    }
    if (maxRating === undefined || album.rating > maxRating) {
      maxRating = album.rating;
    }
  }

  return { minRating, maxRating, unratedCount };
}

// ===== MAIN GENERATOR =====

export interface GenerateWallpapersOptions {
  albums: MusicAlbum[];
  mode: WallpaperSelectionMode;
  config?: Partial<WallpaperConfig>;
  onProgress?: (progress: { phase: string; current: number; total: number }) => void;
}

export interface GenerateWallpapersResult {
  wallpapers: GeneratedWallpaper[];
  skipped: SkippedAlbumInfo[];
}

export async function generateOklabRowWallpapers({
  albums,
  mode,
  config: partialConfig,
  onProgress,
}: GenerateWallpapersOptions): Promise<GenerateWallpapersResult> {
  const config: WallpaperConfig = {
    ...DEFAULT_WALLPAPER_CONFIG,
    ...partialConfig,
  };

  const initialPartition = partitionAlbumsForMode(
    albums,
    mode,
    config.maxPerWallpaper
  );
  const skipped: SkippedAlbumInfo[] = [...initialPartition.missingCover];

  // Load candidate cover images and compute perceptual OKLAB averages
  // For top-rated, try loading beyond maxPerWallpaper if some fail so we still fill up to the limit if possible.
  const candidatesToLoad =
    mode === 'top-rated'
      ? sortAlbumsByRatingDesc(
          albums.filter((a) => a.rating !== undefined && a.coverUrl)
        )
      : initialPartition.included;

  const targetCountLimit =
    mode === 'top-rated' ? config.maxPerWallpaper : Infinity;

  interface LoadedAlbum {
    album: MusicAlbum;
    img: HTMLImageElement;
    avgOklab: OklabTriple;
  }

  const loaded: LoadedAlbum[] = [];
  const totalToLoad =
    mode === 'top-rated'
      ? Math.min(candidatesToLoad.length, config.maxPerWallpaper)
      : candidatesToLoad.length;

  for (let i = 0; i < candidatesToLoad.length; i++) {
    if (loaded.length >= targetCountLimit) break;
    const album = candidatesToLoad[i];
    if (!album.coverUrl) continue;

    onProgress?.({
      phase: 'Analyzing album covers in OKLAB',
      current: Math.min(loaded.length + 1, totalToLoad || 1),
      total: Math.max(totalToLoad, loaded.length + 1),
    });

    try {
      const img = await loadImage(album.coverUrl);
      const avgOklab = computeAverageOklab(img, config.backgroundColor);
      loaded.push({ album, img, avgOklab });
    } catch {
      skipped.push({ album, reason: 'load-failed' });
    }
  }

  if (loaded.length === 0) {
    return { wallpapers: [], skipped };
  }

  const loadedChunks =
    mode === 'top-rated'
      ? [loaded.slice(0, config.maxPerWallpaper)]
      : chunkArray(loaded, Math.max(1, config.maxPerWallpaper));

  const wallpapers: GeneratedWallpaper[] = [];

  for (let chunkIdx = 0; chunkIdx < loadedChunks.length; chunkIdx++) {
    const chunk = loadedChunks[chunkIdx];
    const n = chunk.length;

    onProgress?.({
      phase: `Arranging wallpaper ${chunkIdx + 1} of ${loadedChunks.length}`,
      current: chunkIdx + 1,
      total: loadedChunks.length,
    });

    // Yield briefly to keep UI responsive between heavy chunks
    await new Promise((r) => setTimeout(r, 0));

    const { cols, rows } = calculateGrid(n, config.canvasWidth, config.canvasHeight);
    const numSlots = cols * rows;
    const { slotTargets, targetGridHex } = buildMode7RadialTargets(cols, rows);

    // Match the Python script Mode 7: assign all n images to the first n slots
    const nAssign = Math.min(n, numSlots);
    const targetsUsed = slotTargets.slice(0, nAssign);

    const costMatrix: Float64Array[] = new Array(n);
    for (let i = 0; i < n; i++) {
      const row = new Float64Array(nAssign);
      const [l1, a1, b1] = chunk[i].avgOklab;
      for (let j = 0; j < nAssign; j++) {
        const [l2, a2, b2] = targetsUsed[j];
        const dl = l1 - l2;
        const da = a1 - a2;
        const db = b1 - b2;
        row[j] = Math.sqrt(dl * dl + da * da + db * db);
      }
      costMatrix[i] = row;
    }

    const assignment = solveLinearSumAssignment(costMatrix, n, nAssign);

    // Render onto full-resolution canvas
    const canvas = document.createElement('canvas');
    canvas.width = config.canvasWidth;
    canvas.height = config.canvasHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Could not initialize 2D canvas context');
    }

    ctx.fillStyle = config.backgroundColor;
    ctx.fillRect(0, 0, config.canvasWidth, config.canvasHeight);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    const albumSize = Math.max(
      1,
      Math.floor(
        Math.min(
          (config.canvasWidth - config.margin * (cols - 1)) / cols,
          (config.canvasHeight - config.margin * (rows - 1)) / rows
        )
      )
    );

    const gridWidth = cols * albumSize + config.margin * (cols - 1);
    const gridHeight = rows * albumSize + config.margin * (rows - 1);
    const xOffset = Math.floor((config.canvasWidth - gridWidth) / 2);
    const yOffset = Math.floor((config.canvasHeight - gridHeight) / 2);

    const placements: WallpaperPlacement[] = [];

    for (let imgIdx = 0; imgIdx < n; imgIdx++) {
      const slotIdx = assignment[imgIdx];
      const item = chunk[imgIdx];
      const row = Math.floor(slotIdx / cols);
      const col = slotIdx % cols;
      const x = xOffset + col * (albumSize + config.margin);
      const y = yOffset + row * (albumSize + config.margin);

      drawCoverImage(ctx, item.img, x, y, albumSize);

      const target = targetsUsed[slotIdx];
      placements.push({
        slotIdx,
        row,
        col,
        album: item.album,
        avgOklab: item.avgOklab,
        targetOklab: target,
        targetHex: oklabToHex(target[0], target[1], target[2]),
      });
    }

    placements.sort((a, b) => a.slotIdx - b.slotIdx);

    const chunkAlbums = chunk.map((c) => c.album);
    const { minRating, maxRating, unratedCount } = formatRatingSummary(chunkAlbums);

    const modeSlug = sanitizeFileSegment(mode);
    const suffix =
      loadedChunks.length > 1
        ? `-${String(chunkIdx + 1).padStart(2, '0')}-of-${String(
            loadedChunks.length
          ).padStart(2, '0')}`
        : '';
    const fileName = `album-wallpaper-oklab-${modeSlug}${suffix}.png`;

    wallpapers.push({
      index: chunkIdx + 1,
      total: loadedChunks.length,
      cols,
      rows,
      albumCount: n,
      minRating,
      maxRating,
      unratedCount,
      dataUrl: canvas.toDataURL('image/png'),
      fileName,
      placements,
      targetGridHex,
      width: config.canvasWidth,
      height: config.canvasHeight,
    });
  }

  return { wallpapers, skipped };
}

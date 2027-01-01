import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  Image as ImageIcon,
  Loader2,
  Palette,
  Sparkles,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import type { MusicAlbum } from '../../shared/types/index.ts';
import { getMusicRatingColorClass } from './musicRating.ts';
import { formatRating } from './musicVaultHelpers.ts';
import {
  buildMode7RadialTargets,
  calculateGrid,
  DEFAULT_WALLPAPER_CONFIG,
  generateOklabRowWallpapers,
  partitionAlbumsForMode,
} from './oklabWallpaper.ts';
import type {
  GeneratedWallpaper,
  SkippedAlbumInfo,
  WallpaperSelectionMode,
} from './oklabWallpaper.ts';

interface MusicWallpaperPanelProps {
  albums: MusicAlbum[];
  loading: boolean;
  headerTabs: ReactNode;
  onOpenAlbum: (album: MusicAlbum) => void;
}

const RESOLUTION_PRESETS = [
  { id: '1920x1080', label: '1920 × 1080 (Full HD)', width: 1920, height: 1080 },
  { id: '2560x1440', label: '2560 × 1440 (QHD)', width: 2560, height: 1440 },
  { id: '3840x2160', label: '3840 × 2160 (4K)', width: 3840, height: 2160 },
  { id: '1080x1920', label: '1080 × 1920 (Portrait)', width: 1080, height: 1920 },
] as const;

const CAP_PRESETS = [36, 64, 100, 144];

function formatRangeBadge(wp: GeneratedWallpaper): string {
  if (wp.maxRating === undefined && wp.minRating === undefined) {
    return 'Unrated';
  }
  const hi = wp.maxRating !== undefined ? formatRating(wp.maxRating) : '—';
  const lo = wp.minRating !== undefined ? formatRating(wp.minRating) : '—';
  if (wp.unratedCount > 0) {
    return `${hi} → Unrated`;
  }
  return hi === lo ? `${hi}/10` : `${hi} → ${lo}`;
}

function triggerDownload(dataUrl: string, fileName: string) {
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export function MusicWallpaperPanel({
  albums,
  loading,
  headerTabs,
  onOpenAlbum,
}: MusicWallpaperPanelProps) {
  const [mode, setMode] = useState<WallpaperSelectionMode>('top-rated');
  const [maxPerWallpaper, setMaxPerWallpaper] = useState<number>(
    DEFAULT_WALLPAPER_CONFIG.maxPerWallpaper
  );
  const [resolutionId, setResolutionId] = useState<string>('1920x1080');
  const [margin, setMargin] = useState<number>(DEFAULT_WALLPAPER_CONFIG.margin);

  const [generating, setGenerating] = useState(false);
  const [progress, setProgress] = useState<{
    phase: string;
    current: number;
    total: number;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [wallpapers, setWallpapers] = useState<GeneratedWallpaper[]>([]);
  const [skippedAfterRun, setSkippedAfterRun] = useState<SkippedAlbumInfo[] | null>(null);
  const [activeWallpaperIdx, setActiveWallpaperIdx] = useState(0);
  const [showSkippedList, setShowSkippedList] = useState(false);
  const [lastRunMode, setLastRunMode] = useState<WallpaperSelectionMode | null>(null);

  const resolution =
    RESOLUTION_PRESETS.find((r) => r.id === resolutionId) ?? RESOLUTION_PRESETS[0];

  const previews = useMemo(() => {
    const safeCap = Math.max(1, Math.min(400, Math.floor(maxPerWallpaper) || 144));
    return {
      'ten-only': partitionAlbumsForMode(albums, 'ten-only', safeCap),
      'top-rated': partitionAlbumsForMode(albums, 'top-rated', safeCap),
      'all-descending': partitionAlbumsForMode(albums, 'all-descending', safeCap),
    };
  }, [albums, maxPerWallpaper]);

  const currentPreview = previews[mode];

  const previewGrid = useMemo(() => {
    const firstChunkLen = currentPreview.chunks[0]?.length ?? 0;
    return calculateGrid(firstChunkLen, resolution.width, resolution.height);
  }, [currentPreview.chunks, resolution.width, resolution.height]);

  const previewTargetMap = useMemo(() => {
    const rows = Math.max(1, previewGrid.rows || 9);
    const cols = Math.max(1, previewGrid.cols || 16);
    return {
      cols,
      rows,
      hex: buildMode7RadialTargets(cols, rows).targetGridHex,
    };
  }, [previewGrid.cols, previewGrid.rows]);

  const activeWallpaper = wallpapers[activeWallpaperIdx] ?? null;

  // Show exact skipped list from the last run when viewing the same mode,
  // otherwise show the live pre-flight missing-cover count.
  const displayedSkipped: SkippedAlbumInfo[] =
    skippedAfterRun !== null && lastRunMode === mode
      ? skippedAfterRun
      : currentPreview.missingCover;

  const isPostRunWarnings = skippedAfterRun !== null && lastRunMode === mode;

  async function handleGenerate() {
    setGenerating(true);
    setErrorMsg(null);
    setProgress({ phase: 'Preparing albums', current: 0, total: 1 });
    try {
      const safeCap = Math.max(1, Math.min(400, Math.floor(maxPerWallpaper) || 144));
      const result = await generateOklabRowWallpapers({
        albums,
        mode,
        config: {
          canvasWidth: resolution.width,
          canvasHeight: resolution.height,
          maxPerWallpaper: safeCap,
          margin: Math.max(0, Math.min(32, Math.floor(margin) || 0)),
        },
        onProgress: setProgress,
      });

      setWallpapers(result.wallpapers);
      setSkippedAfterRun(result.skipped);
      setLastRunMode(mode);
      setActiveWallpaperIdx(0);
      if (result.skipped.length > 0) {
        setShowSkippedList(true);
      }
      if (result.wallpapers.length === 0) {
        setErrorMsg(
          mode === 'ten-only'
            ? 'No 10/10 albums with cover art were found to generate a wallpaper.'
            : 'No matching albums with cover art were found to generate a wallpaper.'
        );
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Failed to generate wallpaper.'
      );
    } finally {
      setGenerating(false);
      setProgress(null);
    }
  }

  async function handleDownloadAll() {
    for (let i = 0; i < wallpapers.length; i++) {
      triggerDownload(wallpapers[i].dataUrl, wallpapers[i].fileName);
      if (i < wallpapers.length - 1) {
        await new Promise((r) => setTimeout(r, 220));
      }
    }
  }

  const modeOptions: {
    id: WallpaperSelectionMode;
    title: string;
    description: string;
    meta: string;
  }[] = [
    {
      id: 'ten-only',
      title: '10/10 Only',
      description: 'Includes only albums rated 10/10.',
      meta: `${previews['ten-only'].included.length} ready${
        previews['ten-only'].missingCover.length > 0
          ? ` · ${previews['ten-only'].missingCover.length} no cover`
          : ''
      }`,
    },
    {
      id: 'top-rated',
      title: 'Top Rated',
      description: 'Highest-rated albums available, up to the grid limit.',
      meta: `${previews['top-rated'].included.length} selected${
        previews['top-rated'].missingCover.length > 0
          ? ` · ${previews['top-rated'].missingCover.length} no cover`
          : ''
      }`,
    },
    {
      id: 'all-descending',
      title: 'All (Descending)',
      description: 'Creates multiple wallpapers from highest rated to unrated.',
      meta: `${previews['all-descending'].chunks.length} wallpaper${
        previews['all-descending'].chunks.length === 1 ? '' : 's'
      } · ${previews['all-descending'].included.length} covers`,
    },
  ];

  return (
    <div className="flex-1 min-h-0 p-6 flex flex-col overflow-hidden">
      <div className="flex-1 min-h-0 flex flex-col rounded-xl bg-[#0D1320] border border-white/[0.08] overflow-hidden">
        {/* Header Bar */}
        <div className="shrink-0 px-5 py-3.5 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            {headerTabs}
            <div className="hidden sm:flex items-center gap-1.5 text-xs text-slate-400">
              <Palette size={13} className="text-blue-400" />
              <span className="font-medium text-slate-200">
                Radial Perceptual OKLAB (Mode 7)
              </span>
            </div>
          </div>

          <div className="font-mono-tabular text-xs text-slate-400">
            {currentPreview.chunks.length > 0
              ? `${currentPreview.chunks.length} × wallpaper · ${previewGrid.cols}×${previewGrid.rows} first grid`
              : '0 albums ready'}
          </div>
        </div>

        {/* Main Split Content */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
          {/* Left Controls */}
          <aside className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-white/[0.08] p-5 overflow-y-auto space-y-5">
            {/* 3 Selection Sub-Options */}
            <div className="space-y-2.5">
              <div className="text-xs font-semibold text-slate-200">
                Album Selection
              </div>
              <div className="space-y-2" role="radiogroup" aria-label="Wallpaper album selection">
                {modeOptions.map((opt) => {
                  const selected = mode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => {
                        setMode(opt.id);
                        setErrorMsg(null);
                      }}
                      className={`w-full text-left p-3 rounded-lg border transition-colors ${
                        selected
                          ? 'bg-blue-500/12 border-blue-400/50 text-white'
                          : 'bg-[#090D16] border-white/[0.08] text-slate-300 hover:border-white/[0.16]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-100">
                          {opt.title}
                        </span>
                        <span
                          className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                            selected
                              ? 'border-blue-400 bg-blue-600 text-white'
                              : 'border-white/[0.2] bg-transparent'
                          }`}
                        >
                          {selected && <Check size={10} strokeWidth={3} />}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">
                        {opt.description}
                      </p>
                      <div className="font-mono-tabular text-[11px] text-blue-300 mt-1.5">
                        {opt.meta}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Grid & Output Controls */}
            <div className="space-y-3.5 pt-4 border-t border-white/[0.08]">
              <div className="text-xs font-semibold text-slate-200">
                Canvas Settings
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="wp-max-per-input"
                  className="flex items-center justify-between text-xs text-slate-400"
                >
                  <span>Max albums per wallpaper</span>
                  <span className="font-mono-tabular text-slate-200">
                    {maxPerWallpaper}
                  </span>
                </label>
                <div className="flex items-center gap-1.5">
                  {CAP_PRESETS.map((cap) => (
                    <button
                      key={cap}
                      type="button"
                      onClick={() => setMaxPerWallpaper(cap)}
                      className={`flex-1 h-7 rounded-md font-mono-tabular text-[11px] border transition-colors ${
                        maxPerWallpaper === cap
                          ? 'bg-blue-600 border-blue-500 text-white'
                          : 'bg-[#090D16] border-white/[0.08] text-slate-400 hover:text-slate-100'
                      }`}
                    >
                      {cap}
                    </button>
                  ))}
                  <input
                    id="wp-max-per-input"
                    type="number"
                    min={1}
                    max={400}
                    value={maxPerWallpaper}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      if (Number.isFinite(val)) {
                        setMaxPerWallpaper(Math.max(1, Math.min(400, Math.floor(val))));
                      }
                    }}
                    className="w-16 h-7 px-2 rounded-md bg-[#090D16] border border-white/[0.1] font-mono-tabular text-[11px] text-slate-100 focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="wp-resolution-select"
                  className="block text-xs text-slate-400"
                >
                  Resolution
                </label>
                <select
                  id="wp-resolution-select"
                  value={resolutionId}
                  onChange={(e) => setResolutionId(e.target.value)}
                  className="w-full h-8 px-2.5 rounded-lg bg-[#090D16] border border-white/[0.1] text-xs text-slate-100 focus:outline-none focus:border-blue-500"
                >
                  {RESOLUTION_PRESETS.map((preset) => (
                    <option key={preset.id} value={preset.id}>
                      {preset.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="wp-margin-range"
                  className="flex items-center justify-between text-xs text-slate-400"
                >
                  <span>Tile gap (margin)</span>
                  <span className="font-mono-tabular text-slate-200">
                    {margin}px
                  </span>
                </label>
                <input
                  id="wp-margin-range"
                  type="range"
                  min={0}
                  max={24}
                  step={1}
                  value={margin}
                  onChange={(e) => setMargin(Number(e.target.value))}
                  className="w-full accent-blue-500 cursor-pointer"
                />
              </div>
            </div>

            {/* Generate Action */}
            <div className="space-y-2.5 pt-2">
              <button
                type="button"
                disabled={generating || loading || currentPreview.included.length === 0}
                onClick={() => void handleGenerate()}
                className="w-full h-10 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-xs font-semibold text-white flex items-center justify-center gap-2 transition-colors"
              >
                {generating ? (
                  <>
                    <Loader2 size={14} className="animate-spin" />
                    <span>
                      {progress
                        ? `${progress.phase} (${progress.current}/${progress.total})`
                        : 'Generating...'}
                    </span>
                  </>
                ) : (
                  <>
                    <Sparkles size={14} />
                    <span>
                      {currentPreview.chunks.length > 1
                        ? `Generate ${currentPreview.chunks.length} Wallpapers`
                        : 'Generate Wallpaper'}
                    </span>
                  </>
                )}
              </button>

              {errorMsg && (
                <div className="px-3 py-2 rounded-lg bg-rose-500/15 border border-rose-400/35 text-xs text-rose-200">
                  {errorMsg}
                </div>
              )}
            </div>

            {/* Missing Cover / Skipped Albums Warning */}
            {displayedSkipped.length > 0 && (
              <div className="rounded-xl bg-amber-500/10 border border-amber-400/30 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowSkippedList((v) => !v)}
                  className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-amber-500/10 transition-colors"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <AlertTriangle size={14} className="text-amber-300 shrink-0" />
                    <span className="text-xs font-semibold text-amber-200 truncate">
                      {displayedSkipped.length} album
                      {displayedSkipped.length === 1 ? '' : 's'}{' '}
                      {isPostRunWarnings ? 'skipped' : 'missing cover art'}
                    </span>
                  </div>
                  {showSkippedList ? (
                    <ChevronUp size={14} className="text-amber-300 shrink-0" />
                  ) : (
                    <ChevronDown size={14} className="text-amber-300 shrink-0" />
                  )}
                </button>

                {showSkippedList && (
                  <div className="px-3.5 pb-3 space-y-1.5 max-h-56 overflow-y-auto border-t border-amber-400/20 pt-2.5">
                    <p className="text-[11px] text-amber-100/80 mb-2">
                      These albums were excluded from generation. Click any album to upload a cover.
                    </p>
                    {displayedSkipped.map(({ album, reason }) => (
                      <button
                        key={album.id}
                        type="button"
                        onClick={() => onOpenAlbum(album)}
                        className="w-full px-2.5 py-1.5 rounded-md bg-[#090D16]/70 hover:bg-[#090D16] border border-white/[0.06] flex items-center justify-between gap-2 text-left transition-colors"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="text-xs text-slate-100 truncate">
                            {album.title}
                          </div>
                          <div className="text-[10px] text-slate-400 truncate">
                            {album.artistName || 'Unknown artist'}
                            {' · '}
                            {reason === 'no-cover' ? 'No cover' : 'Failed to load'}
                          </div>
                        </div>
                        {album.rating !== undefined && (
                          <span
                            className={`font-mono-tabular text-[11px] font-semibold shrink-0 ${getMusicRatingColorClass(
                              album.rating
                            )}`}
                          >
                            {formatRating(album.rating)}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </aside>

          {/* Right Preview Stage */}
          <section className="lg:col-span-8 flex flex-col min-h-0 bg-[#090D16] overflow-hidden">
            {activeWallpaper ? (
              <>
                {/* Preview Toolbar */}
                <div className="shrink-0 px-5 py-3 border-b border-white/[0.08] bg-[#0B101B] flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    {wallpapers.length > 1 && (
                      <div className="flex items-center gap-1 overflow-x-auto max-w-full">
                        {wallpapers.map((wp, idx) => (
                          <button
                            key={wp.fileName}
                            type="button"
                            onClick={() => setActiveWallpaperIdx(idx)}
                            className={`px-2.5 py-1 rounded-md text-[11px] font-mono-tabular whitespace-nowrap shrink-0 border transition-colors ${
                              idx === activeWallpaperIdx
                                ? 'bg-blue-600 border-blue-500 text-white'
                                : 'bg-[#090D16] border-white/[0.08] text-slate-400 hover:text-slate-100'
                            }`}
                          >
                            #{wp.index} · {formatRangeBadge(wp)}
                          </button>
                        ))}
                      </div>
                    )}

                    <div className="flex items-center gap-2 text-xs text-slate-400 font-mono-tabular">
                      <span>
                        {activeWallpaper.cols}×{activeWallpaper.rows}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{activeWallpaper.albumCount} albums</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatRangeBadge(activeWallpaper)}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        triggerDownload(
                          activeWallpaper.dataUrl,
                          activeWallpaper.fileName
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white transition-colors whitespace-nowrap"
                    >
                      <Download size={13} />
                      <span>
                        Download PNG
                        {wallpapers.length > 1 ? ` #${activeWallpaper.index}` : ''}
                      </span>
                    </button>

                    {wallpapers.length > 1 && (
                      <button
                        type="button"
                        onClick={() => void handleDownloadAll()}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#141C2B] hover:bg-[#1C273C] border border-white/[0.1] text-xs font-medium text-slate-100 transition-colors whitespace-nowrap"
                      >
                        <Download size={13} />
                        <span>Download All ({wallpapers.length})</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Rendered Wallpaper + Radial Target Map */}
                <div className="flex-1 min-h-0 p-5 flex flex-col items-center justify-center gap-3 overflow-auto">
                  <div className="relative max-w-full flex items-center justify-center">
                    <img
                      src={activeWallpaper.dataUrl}
                      alt={`Radial perceptual OKLAB Mode 7 album wallpaper ${activeWallpaper.index}`}
                      className="max-w-full max-h-[calc(100vh-290px)] rounded-lg border border-white/[0.12] bg-black object-contain"
                    />
                  </div>

                  {/* Compact 2D Radial OKLAB Target Map Legend */}
                  <div className="shrink-0 flex items-center gap-3 px-3 py-2 rounded-lg bg-[#0B101B] border border-white/[0.08]">
                    <div
                      className="grid gap-[1px] bg-black/80 rounded overflow-hidden border border-white/[0.12] shrink-0"
                      style={{
                        gridTemplateColumns: `repeat(${activeWallpaper.cols}, minmax(0, 1fr))`,
                        width: 64,
                        aspectRatio: `${activeWallpaper.width} / ${activeWallpaper.height}`,
                      }}
                      title="Radial OKLAB target color map (white center → saturated ring → dark edges)"
                    >
                      {activeWallpaper.targetGridHex.map((hex, idx) => (
                        <div key={idx} style={{ backgroundColor: hex }} />
                      ))}
                    </div>
                    <span className="text-[11px] text-slate-400">
                      OKLAB Radial Target Map · White center → color ring → dark edges
                    </span>
                  </div>
                </div>
              </>
            ) : (
              /* Pre-generation Placeholder */
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center gap-5">
                <div
                  className="relative w-64 sm:w-80 rounded-xl overflow-hidden border border-white/[0.12] bg-black"
                  style={{ aspectRatio: `${resolution.width} / ${resolution.height}` }}
                >
                  <div
                    className="absolute inset-0 grid gap-[2px] p-[2px] opacity-65"
                    style={{
                      gridTemplateColumns: `repeat(${previewTargetMap.cols}, minmax(0, 1fr))`,
                    }}
                  >
                    {previewTargetMap.hex.map((hex, idx) => (
                      <div
                        key={idx}
                        className="rounded-[2px]"
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                  <div className="absolute inset-0 bg-[#090D16]/45 flex flex-col items-center justify-center gap-1.5 p-4 backdrop-blur-[1px]">
                    <ImageIcon size={26} className="text-slate-100 drop-shadow" />
                    <span className="font-mono-tabular text-xs font-semibold text-white drop-shadow">
                      {resolution.width} × {resolution.height}
                    </span>
                    <span className="text-[11px] text-slate-200 drop-shadow">
                      {currentPreview.included.length > 0
                        ? `${currentPreview.included.length} covers · ${currentPreview.chunks.length} wallpaper${
                            currentPreview.chunks.length === 1 ? '' : 's'
                          }`
                        : 'No albums with cover art match this mode'}
                    </span>
                  </div>
                </div>

                <div className="max-w-md space-y-1.5">
                  <h3 className="text-sm font-semibold text-slate-100">
                    Radial Perceptual OKLAB Wallpaper Generator
                  </h3>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Builds a smooth radial gradient in perceptual OKLAB space—white center transitioning into a saturated color ring and fading gently to dark edges. Albums are globally matched to their closest perceived slot using optimal linear sum assignment.
                  </p>
                </div>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

import {
  CalendarPlus,
  CheckSquare,
  Disc3,
  ImagePlus,
  Link2,
  ListMusic,
  Plus,
  Save,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { DragEvent, FormEvent } from 'react';
import type {
  MusicAlbum,
  MusicLibraryState,
  MusicLikedSong,
} from '../../shared/types/index.ts';
import { getMusicRatingColorClass } from './musicRating.ts';
import {
  buildAlbumPreview,
  ddMmYyyyToIso,
  formatRating,
  isoToDdMmYyyy,
  isValidReleaseDateInput,
  parseRatingInput,
  readCoverFileAsDataUrl,
} from './musicVaultHelpers.ts';

interface MusicAlbumModalProps {
  open: boolean;
  initialAlbum: MusicAlbum | null;
  presetArtist?: string;
  presetTitle?: string;
  libraryAlbums: MusicAlbum[];
  libraryExists: boolean;
  allArtistNames: string[];
  onLibraryUpdated: (library: MusicLibraryState, notice: string) => void;
  onScheduleListen: (preset: { title: string; description: string }) => void;
  onCreateListenTask: (preset: {
    title: string;
    description: string;
    labels?: string[];
  }) => void;
  onClose: () => void;
}

export function MusicAlbumModal({
  open,
  initialAlbum,
  presetArtist = '',
  presetTitle = '',
  libraryAlbums,
  libraryExists,
  allArtistNames,
  onLibraryUpdated,
  onScheduleListen,
  onCreateListenTask,
  onClose,
}: MusicAlbumModalProps) {
  const [originalAlbumTitle, setOriginalAlbumTitle] = useState<string | undefined>(
    undefined
  );
  const [albumTitle, setAlbumTitle] = useState('');
  const [albumArtist, setAlbumArtist] = useState('');
  const [albumDate, setAlbumDate] = useState('');
  const [albumRatingInput, setAlbumRatingInput] = useState('');
  const [albumCoverUrl, setAlbumCoverUrl] = useState<string | undefined>(undefined);
  const [pendingCoverDataUrl, setPendingCoverDataUrl] = useState<string | null>(null);
  const [coverBusy, setCoverBusy] = useState(false);
  const [isDraggingCover, setIsDraggingCover] = useState(false);
  const coverInputRef = useRef<HTMLInputElement | null>(null);

  const [likedSongs, setLikedSongs] = useState<MusicLikedSong[]>([]);
  const [newSongInput, setNewSongInput] = useState('');
  const [newSongWikilink, setNewSongWikilink] = useState(false);
  const [newSongStarred, setNewSongStarred] = useState(false);
  const [bulkPasteOpen, setBulkPasteOpen] = useState(false);
  const [bulkPasteText, setBulkPasteText] = useState('');

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (initialAlbum) {
      setOriginalAlbumTitle(initialAlbum.hasFile ? initialAlbum.title : undefined);
      setAlbumTitle(initialAlbum.title);
      setAlbumArtist(initialAlbum.artistName || '');
      setAlbumDate(initialAlbum.date || '');
      setAlbumRatingInput(
        initialAlbum.rating !== undefined ? formatRating(initialAlbum.rating) : ''
      );
      setAlbumCoverUrl(initialAlbum.coverUrl);
      setPendingCoverDataUrl(null);
      setLikedSongs(
        initialAlbum.likedSongs.length > 0
          ? initialAlbum.likedSongs.map((s) => ({ ...s }))
          : []
      );
    } else {
      setOriginalAlbumTitle(undefined);
      setAlbumTitle(presetTitle);
      setAlbumArtist(presetArtist);
      setAlbumDate('');
      setAlbumRatingInput('');
      setAlbumCoverUrl(undefined);
      setPendingCoverDataUrl(null);
      setLikedSongs([]);
    }
    setNewSongInput('');
    setNewSongWikilink(false);
    setNewSongStarred(false);
    setBulkPasteOpen(false);
    setBulkPasteText('');
    setErrorMsg(null);
  }, [open, initialAlbum, presetArtist, presetTitle]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        onClose();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const albumPreviewText = useMemo(
    () => buildAlbumPreview(albumDate, albumArtist, albumRatingInput, likedSongs),
    [albumDate, albumArtist, albumRatingInput, likedSongs]
  );

  if (!open) return null;

  const parsedCurrentRating = parseRatingInput(albumRatingInput);
  const starredSongCount = likedSongs.filter((s) => s.starred).length;
  const activeCoverPreview = pendingCoverDataUrl || albumCoverUrl;

  function addLikedSong() {
    const clean = newSongInput.trim();
    if (!clean) return;
    setLikedSongs((prev) => [
      ...prev,
      { title: clean, wikilink: newSongWikilink, starred: newSongStarred },
    ]);
    setNewSongInput('');
    setNewSongStarred(false);
  }

  function applyBulkPasteSongs() {
    const lines = bulkPasteText
      .split(/\r?\n/)
      .map((l) => l.replace(/^\s*[-*]\s*/, '').trim())
      .filter(Boolean);

    if (lines.length === 0) {
      setBulkPasteOpen(false);
      return;
    }

    const parsed: MusicLikedSong[] = lines
      .map((rawLine) => {
        let line = rawLine;
        let starred = false;
        if (/^(?:★|⭐)\s*/u.test(line)) {
          starred = true;
          line = line.replace(/^(?:★|⭐)\s*/u, '').trim();
        }
        const wiki = /^\[\[(.+?)\]\]$/.exec(line);
        if (wiki) {
          return { title: wiki[1].trim(), wikilink: true, starred };
        }
        return { title: line, wikilink: false, starred };
      })
      .filter((s) => s.title.length > 0);

    setLikedSongs((prev) => [...prev, ...parsed]);
    setBulkPasteText('');
    setBulkPasteOpen(false);
  }

  async function handleSelectCoverFile(file: File | null | undefined) {
    if (!file) return;
    setErrorMsg(null);
    try {
      const dataUrl = await readCoverFileAsDataUrl(file);
      const cleanTitle = albumTitle.trim();
      const isExistingAlbum =
        Boolean(cleanTitle) &&
        libraryAlbums.some(
          (a) => a.title.toLowerCase() === cleanTitle.toLowerCase()
        );

      if (isExistingAlbum) {
        setCoverBusy(true);
        const res = await fetch('/api/music/albums/cover', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            albumTitle: cleanTitle,
            dataUrl,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data?.error || 'Could not upload cover photo');
        }
        const nextLib = data as MusicLibraryState;
        const matched = nextLib.albums.find(
          (a) => a.title.toLowerCase() === cleanTitle.toLowerCase()
        );
        setAlbumCoverUrl(matched?.coverUrl);
        setPendingCoverDataUrl(null);
        onLibraryUpdated(nextLib, `Linked cover photo to "${cleanTitle}"`);
      } else {
        setPendingCoverDataUrl(dataUrl);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to process cover photo'
      );
    } finally {
      setCoverBusy(false);
      if (coverInputRef.current) {
        coverInputRef.current.value = '';
      }
    }
  }

  async function handleRemoveCoverPhoto() {
    setErrorMsg(null);
    if (pendingCoverDataUrl) {
      setPendingCoverDataUrl(null);
      return;
    }
    const targetTitle = albumTitle.trim() || originalAlbumTitle;
    if (!targetTitle || !albumCoverUrl) return;
    setCoverBusy(true);
    try {
      const res = await fetch('/api/music/albums/cover', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ albumTitle: targetTitle }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Could not remove cover photo');
      }
      setAlbumCoverUrl(undefined);
      onLibraryUpdated(
        data as MusicLibraryState,
        `Removed cover photo from "${targetTitle}"`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to remove cover photo'
      );
    } finally {
      setCoverBusy(false);
    }
  }

  function handleCoverDrop(e: DragEvent<HTMLElement>) {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingCover(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void handleSelectCoverFile(file);
    }
  }

  async function handleSaveAlbum(e: FormEvent) {
    e.preventDefault();
    if (!albumTitle.trim() || !albumArtist.trim()) {
      setErrorMsg('Album title and Artist name are required.');
      return;
    }

    if (!isValidReleaseDateInput(albumDate)) {
      setErrorMsg(
        'Release date must be DD/MM/YYYY, MM/YYYY, or YYYY (or leave blank).'
      );
      return;
    }

    let ratingPayload: number | null = null;
    if (albumRatingInput.trim() !== '') {
      const parsed = parseRatingInput(albumRatingInput);
      if (parsed === undefined) {
        setErrorMsg('Album rating must be a number between 0 and 10.');
        return;
      }
      ratingPayload = parsed;
    }

    setSaving(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/music/albums', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: albumTitle.trim(),
          originalTitle: originalAlbumTitle,
          artistName: albumArtist.trim(),
          date: albumDate.trim(),
          rating: ratingPayload,
          likedSongs: likedSongs
            .filter((s) => s.title.trim().length > 0)
            .map((s) => ({
              title: s.title.trim(),
              wikilink: Boolean(s.wikilink),
              starred: Boolean(s.starred),
            })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Could not write album markdown');
      }
      let latestLibrary = data as MusicLibraryState;

      if (pendingCoverDataUrl) {
        const coverRes = await fetch('/api/music/albums/cover', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            albumTitle: albumTitle.trim(),
            dataUrl: pendingCoverDataUrl,
          }),
        });
        const coverData = await coverRes.json();
        if (!coverRes.ok) {
          throw new Error(
            coverData?.error || 'Album saved, but cover photo upload failed'
          );
        }
        latestLibrary = coverData as MusicLibraryState;
        setPendingCoverDataUrl(null);
      }

      onLibraryUpdated(
        latestLibrary,
        `Saved "${albumTitle.trim()}"${
          ratingPayload !== null ? ` (${formatRating(ratingPayload)}/10)` : ''
        } and cross-linked ${albumArtist.trim()}`
      );
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save album');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-6"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label={albumTitle.trim() ? `Album: ${albumTitle.trim()}` : 'New Album'}
    >
      <div className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-2xl bg-[#0D1320] border border-white/[0.12] shadow-2xl overflow-hidden tempo-rewind-slide-in">
        {/* Rewind-style Modal Header */}
        <div className="shrink-0 px-5 py-4 border-b border-white/[0.08] bg-[#0B101B] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {activeCoverPreview ? (
              <img
                src={activeCoverPreview}
                alt={`${albumTitle.trim() || 'Album'} cover`}
                className="w-11 h-11 rounded-lg object-cover border border-white/[0.12] shrink-0 bg-[#090D16]"
              />
            ) : (
              <div className="w-11 h-11 rounded-lg border border-white/[0.08] bg-[#090D16] flex items-center justify-center text-slate-500 shrink-0">
                <Disc3 size={20} />
              </div>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <span>{initialAlbum ? 'Album Note' : 'New Album Note'}</span>
                {albumArtist.trim() && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-slate-300 truncate">{albumArtist.trim()}</span>
                  </>
                )}
                {albumDate.trim() && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-tabular">{albumDate.trim()}</span>
                  </>
                )}
                {parsedCurrentRating !== undefined && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span
                      className={`font-mono-tabular font-semibold ${getMusicRatingColorClass(
                        parsedCurrentRating
                      )}`}
                    >
                      {formatRating(parsedCurrentRating)}/10
                    </span>
                  </>
                )}
              </div>
              <h2 className="font-display text-lg font-bold tracking-tight text-white truncate">
                {albumTitle.trim() || 'Untitled Album'}
              </h2>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {albumTitle.trim() && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    onScheduleListen({
                      title: `Listen: ${albumTitle.trim()}`,
                      description: albumArtist.trim()
                        ? `Album by ${albumArtist.trim()}`
                        : '',
                    })
                  }
                  className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg bg-[#141C2B] hover:bg-[#1C273C] border border-white/[0.08] text-xs text-slate-200 whitespace-nowrap"
                >
                  <CalendarPlus size={13} />
                  <span>Schedule Listen</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onCreateListenTask({
                      title: `Listen to ${albumTitle.trim()}`,
                      description: albumArtist.trim()
                        ? `Artist: [[${albumArtist.trim()}]]`
                        : '',
                      labels: ['Music'],
                    })
                  }
                  className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg bg-[#141C2B] hover:bg-[#1C273C] border border-white/[0.08] text-xs text-slate-200 whitespace-nowrap"
                >
                  <CheckSquare size={13} />
                  <span>Add Task</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="Close album dialog"
              className="h-8 w-8 flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06] transition-colors"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <form
          id="music-album-modal-form"
          onSubmit={handleSaveAlbum}
          className="flex-1 min-h-0 overflow-y-auto px-5 sm:px-6 py-5 space-y-5"
        >
          {errorMsg && (
            <div className="px-3.5 py-2 rounded-lg bg-rose-500/15 border border-rose-400/35 text-xs text-rose-200">
              {errorMsg}
            </div>
          )}

          {/* Album Cover Art & Identity */}
          <div className="flex flex-col sm:flex-row gap-4 items-start">
            <div className="shrink-0 flex flex-col items-start gap-2">
              <input
                ref={coverInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                className="hidden"
                onChange={(e) => {
                  void handleSelectCoverFile(e.target.files?.[0]);
                }}
              />
              <button
                type="button"
                disabled={coverBusy}
                onClick={() => coverInputRef.current?.click()}
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDraggingCover(true);
                }}
                onDragLeave={() => setIsDraggingCover(false)}
                onDrop={handleCoverDrop}
                title="Click or drop a photo to link an album cover"
                className={`group relative w-28 h-28 rounded-xl overflow-hidden border transition-all flex items-center justify-center bg-[#090D16] ${
                  isDraggingCover
                    ? 'border-blue-400 ring-2 ring-blue-500/30'
                    : 'border-white/[0.12] hover:border-blue-400/60'
                }`}
              >
                {activeCoverPreview ? (
                  <>
                    <img
                      src={activeCoverPreview}
                      alt={`${albumTitle.trim() || 'Album'} cover`}
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-black/55 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center gap-1 text-[11px] font-medium text-white">
                      <Upload size={14} />
                      <span>{coverBusy ? 'Uploading...' : 'Replace'}</span>
                    </div>
                  </>
                ) : (
                  <div className="flex flex-col items-center justify-center gap-1.5 text-slate-500 group-hover:text-blue-300 px-2 text-center">
                    <ImagePlus size={22} />
                    <span className="text-[11px] font-medium leading-tight">
                      {coverBusy ? 'Uploading...' : 'Add Cover'}
                    </span>
                  </div>
                )}
              </button>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={coverBusy}
                  onClick={() => coverInputRef.current?.click()}
                  className="px-2.5 py-1 rounded-md bg-[#141C2B] hover:bg-[#1C273C] border border-white/[0.08] text-[11px] font-medium text-slate-200 transition-colors"
                >
                  {activeCoverPreview ? 'Change' : 'Upload Photo'}
                </button>
                {activeCoverPreview && (
                  <button
                    type="button"
                    disabled={coverBusy}
                    onClick={() => void handleRemoveCoverPhoto()}
                    title="Remove album cover photo"
                    aria-label="Remove album cover photo"
                    className="p-1 rounded-md bg-[#141C2B] hover:bg-rose-500/20 border border-white/[0.08] text-slate-400 hover:text-rose-300 transition-colors"
                  >
                    <X size={12} />
                  </button>
                )}
              </div>
            </div>

            <div className="flex-1 w-full grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="music-modal-album-title"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                >
                  Album Title
                </label>
                <input
                  id="music-modal-album-title"
                  type="text"
                  maxLength={140}
                  value={albumTitle}
                  onChange={(e) => setAlbumTitle(e.target.value)}
                  placeholder="Don't Push Me Around"
                  className="w-full h-10 px-3 rounded-lg bg-[#090D16] border border-white/[0.1] text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label
                  htmlFor="music-modal-album-artist"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                >
                  Artist
                </label>
                <input
                  id="music-modal-album-artist"
                  type="text"
                  list="tempo-music-modal-artist-suggestions"
                  maxLength={140}
                  value={albumArtist}
                  onChange={(e) => setAlbumArtist(e.target.value)}
                  placeholder="The Zeros"
                  className="w-full h-10 px-3 rounded-lg bg-[#090D16] border border-white/[0.1] text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
                />
                <datalist id="tempo-music-modal-artist-suggestions">
                  {allArtistNames.map((name) => (
                    <option key={name} value={name} />
                  ))}
                </datalist>
              </div>
              <p className="sm:col-span-2 text-[11px] text-slate-500">
                {pendingCoverDataUrl
                  ? 'Cover photo queued — click Save Album & Cross-Link to attach it.'
                  : albumCoverUrl
                    ? 'Cover photo linked and displayed alongside this album.'
                    : 'Upload or drop a PNG, JPG, WEBP, or GIF (max 6 MB) to display next to this album.'}
              </p>
            </div>
          </div>

          {/* Release Date & 0-10 Rating Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="music-modal-album-date"
                className="block text-xs font-medium text-slate-300 mb-1.5"
              >
                Release Date (DD/MM/YYYY or YYYY)
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  id="music-modal-album-date"
                  type="text"
                  maxLength={10}
                  value={albumDate}
                  onChange={(e) => setAlbumDate(e.target.value)}
                  placeholder="24/09/1991"
                  className="w-28 h-9 px-3 rounded-lg bg-[#090D16] border border-white/[0.1] font-mono-tabular text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
                />
                <input
                  type="date"
                  aria-label="Pick album release date"
                  value={ddMmYyyyToIso(albumDate)}
                  onChange={(e) => {
                    if (!e.target.value) {
                      if (ddMmYyyyToIso(albumDate)) setAlbumDate('');
                      return;
                    }
                    const formatted = isoToDdMmYyyy(e.target.value);
                    if (formatted) setAlbumDate(formatted);
                  }}
                  className="h-9 px-2 rounded-lg bg-[#090D16] border border-white/[0.1] font-mono-tabular text-xs text-slate-200 [color-scheme:dark]"
                />
                {albumDate.trim() !== '' && (
                  <button
                    type="button"
                    onClick={() => setAlbumDate('')}
                    className="h-9 px-2.5 rounded-lg bg-[#141C2B] hover:bg-[#1C273C] border border-white/[0.08] text-xs text-slate-300"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>

            <div>
              <label
                htmlFor="music-modal-album-rating"
                className="block text-xs font-medium text-slate-300 mb-1.5"
              >
                Rating (0 – 10)
              </label>
              <div className="flex items-center gap-2.5">
                <input
                  id="music-modal-album-rating"
                  type="number"
                  min={0}
                  max={10}
                  step="any"
                  value={albumRatingInput}
                  onChange={(e) => setAlbumRatingInput(e.target.value)}
                  placeholder="8.5"
                  className={`w-20 h-9 px-2.5 rounded-lg bg-[#090D16] border border-white/[0.1] font-mono-tabular text-xs focus:outline-none focus:border-blue-500 ${
                    parsedCurrentRating !== undefined
                      ? `${getMusicRatingColorClass(parsedCurrentRating)} font-semibold`
                      : 'text-slate-100'
                  }`}
                />
                <input
                  type="range"
                  min={0}
                  max={10}
                  step={0.1}
                  aria-label="Album rating slider"
                  value={parsedCurrentRating ?? 0}
                  onChange={(e) => setAlbumRatingInput(e.target.value)}
                  className="flex-1 accent-blue-500 cursor-pointer"
                />
                {albumRatingInput.trim() !== '' && (
                  <button
                    type="button"
                    onClick={() => setAlbumRatingInput('')}
                    className="h-9 px-2.5 rounded-lg bg-[#141C2B] hover:bg-[#1C273C] border border-white/[0.08] text-xs text-slate-300"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Liked Songs Section */}
          <div className="p-4 rounded-xl bg-[#090D16] border border-white/[0.08] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-medium text-slate-200">
                <ListMusic size={14} className="text-blue-400" />
                <span>Liked Songs</span>
                <span className="font-mono-tabular text-slate-500">
                  · {likedSongs.length} tracks
                  {starredSongCount > 0 ? ` · ${starredSongCount} ★` : ''}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setBulkPasteOpen((v) => !v)}
                className="text-xs text-blue-400 hover:text-blue-300 font-medium"
              >
                {bulkPasteOpen ? 'Close Paste' : 'Paste Tracklist'}
              </button>
            </div>

            {bulkPasteOpen && (
              <div className="space-y-2 p-3 rounded-lg bg-[#111827] border border-white/[0.08]">
                <textarea
                  rows={4}
                  value={bulkPasteText}
                  onChange={(e) => setBulkPasteText(e.target.value)}
                  placeholder={
                    "Paste one song per line (e.g.\n★ Born To Lose\n[[Don't Push Me Around]])"
                  }
                  className="w-full p-2.5 rounded-md bg-[#090D16] border border-white/[0.08] text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={applyBulkPasteSongs}
                    className="px-3 py-1.5 rounded-md bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white"
                  >
                    Append Lines
                  </button>
                </div>
              </div>
            )}

            {likedSongs.length > 0 && (
              <ul className="space-y-1.5">
                {likedSongs.map((song, idx) => (
                  <li key={idx} className="flex items-center gap-2">
                    <span className="font-mono-tabular text-[11px] text-slate-500 w-5 text-right shrink-0">
                      {idx + 1}.
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setLikedSongs((prev) =>
                          prev.map((s, i) =>
                            i === idx ? { ...s, starred: !s.starred } : s
                          )
                        )
                      }
                      aria-label={
                        song.starred
                          ? `Unstar ${song.title}`
                          : `Star ${song.title} as favourite`
                      }
                      title="Star as favourite song"
                      className={`h-8 w-8 rounded-md border flex items-center justify-center transition-colors shrink-0 ${
                        song.starred
                          ? 'bg-amber-500/20 border-amber-400/40 text-amber-300'
                          : 'bg-[#111827] border-white/[0.08] text-slate-500 hover:text-amber-300'
                      }`}
                    >
                      <Star
                        size={13}
                        fill={song.starred ? 'currentColor' : 'none'}
                      />
                    </button>
                    <input
                      type="text"
                      value={song.title}
                      onChange={(e) =>
                        setLikedSongs((prev) =>
                          prev.map((s, i) =>
                            i === idx ? { ...s, title: e.target.value } : s
                          )
                        )
                      }
                      className="flex-1 h-8 px-2.5 rounded-md bg-[#111827] border border-white/[0.08] text-xs text-slate-100 focus:outline-none focus:border-blue-500"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setLikedSongs((prev) =>
                          prev.map((s, i) =>
                            i === idx ? { ...s, wikilink: !s.wikilink } : s
                          )
                        )
                      }
                      title="Toggle [[wikilink]] brackets for this song"
                      className={`h-8 px-2 rounded-md border font-mono-tabular text-[11px] transition-colors shrink-0 ${
                        song.wikilink
                          ? 'bg-blue-500/20 border-blue-400/40 text-blue-200'
                          : 'bg-[#111827] border-white/[0.08] text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      [[ ]]
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setLikedSongs((prev) => prev.filter((_, i) => i !== idx))
                      }
                      aria-label="Remove song"
                      className="p-1.5 text-slate-500 hover:text-rose-300 shrink-0"
                    >
                      <Trash2 size={13} />
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => setNewSongStarred((v) => !v)}
                title="Star next song as favourite"
                aria-label="Star new song"
                className={`h-8 w-8 rounded-md border flex items-center justify-center shrink-0 ${
                  newSongStarred
                    ? 'bg-amber-500/20 border-amber-400/40 text-amber-300'
                    : 'bg-[#111827] border-white/[0.08] text-slate-500 hover:text-amber-300'
                }`}
              >
                <Star
                  size={13}
                  fill={newSongStarred ? 'currentColor' : 'none'}
                />
              </button>
              <input
                type="text"
                value={newSongInput}
                onChange={(e) => setNewSongInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addLikedSong();
                  }
                }}
                placeholder="Add liked song..."
                className="flex-1 h-8 px-2.5 rounded-md bg-[#111827] border border-white/[0.08] text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
              />
              <button
                type="button"
                onClick={() => setNewSongWikilink((v) => !v)}
                title="Wrap next song in [[brackets]]"
                className={`h-8 px-2 rounded-md border font-mono-tabular text-[11px] shrink-0 ${
                  newSongWikilink
                    ? 'bg-blue-500/20 border-blue-400/40 text-blue-200'
                    : 'bg-[#111827] border-white/[0.08] text-slate-400 hover:text-slate-200'
                }`}
              >
                [[ ]]
              </button>
              <button
                type="button"
                onClick={addLikedSong}
                className="h-8 px-3 rounded-md bg-[#141C2B] hover:bg-[#1C273C] border border-white/[0.08] text-xs font-medium text-slate-200 inline-flex items-center gap-1 shrink-0"
              >
                <Plus size={12} />
                <span>Add</span>
              </button>
            </div>
          </div>

          {/* Live Markdown Preview + Auto-link summary */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-3.5 rounded-xl bg-[#090D16] border border-white/[0.08] space-y-2">
              <div className="text-xs font-medium text-slate-300">
                Markdown Preview ({albumTitle.trim() || 'Album'}.md)
              </div>
              <pre className="font-mono-tabular text-xs text-slate-300 whitespace-pre-wrap leading-relaxed">
                {albumPreviewText}
              </pre>
            </div>

            <div className="p-3.5 rounded-xl bg-[#090D16] border border-white/[0.08] space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-medium text-slate-300">
                <Link2 size={13} className="text-blue-400" />
                <span>Auto-Linked Obsidian Updates</span>
              </div>
              <ul className="space-y-1.5 text-xs text-slate-400 font-mono-tabular">
                <li>1. Albums/{albumTitle.trim() || '<Album>'}.md</li>
                <li>2. Albums.md → - [[{albumTitle.trim() || '<Album>'}]]</li>
                <li>
                  3. Artists/{albumArtist.trim() || '<Artist>'}.md → - [[
                  {albumTitle.trim() || '<Album>'}]]
                </li>
                <li>
                  4. Artists.md (### Listened) → - [[
                  {albumArtist.trim() || '<Artist>'}]]
                </li>
              </ul>
            </div>
          </div>
        </form>

        {/* Modal Footer */}
        <div className="shrink-0 px-5 py-3.5 border-t border-white/[0.08] bg-[#0B101B] flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-[#141C2B] hover:bg-[#1C273C] border border-white/[0.08] text-xs font-medium text-slate-200 transition-colors"
          >
            Close
          </button>
          <button
            type="submit"
            form="music-album-modal-form"
            disabled={saving || !libraryExists}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-xs font-semibold text-white transition-colors"
          >
            <Save size={14} />
            <span>{saving ? 'Writing Markdown...' : 'Save Album & Cross-Link'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

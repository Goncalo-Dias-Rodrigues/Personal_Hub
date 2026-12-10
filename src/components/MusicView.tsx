import {
  ArrowRight,
  ArrowUpDown,
  CalendarPlus,
  CheckSquare,
  Disc3,
  FolderCheck,
  FolderOpen,
  ImagePlus,
  Link2,
  ListMusic,
  Plus,
  RefreshCw,
  Save,
  Search,
  Star,
  Trash2,
  Upload,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { DragEvent, FormEvent } from 'react';
import { useCalendar } from '../context/CalendarContext';
import type {
  MusicAlbum,
  MusicArtist,
  MusicLibraryState,
  MusicLikedSong,
} from '../types/calendar';

interface MusicViewProps {
  createAlbumSignal: number;
  onScheduleListen: (preset: { title: string; description: string }) => void;
  onCreateListenTask: (preset: {
    title: string;
    description: string;
    labels?: string[];
  }) => void;
}

type MusicFilterTab = 'albums' | 'listened' | 'to-listen' | 'rankings';
type EditorKind = 'album' | 'artist';
type RankingSortKey =
  | 'rating-desc'
  | 'rating-asc'
  | 'date-desc'
  | 'date-asc'
  | 'starred-desc'
  | 'liked-desc'
  | 'title-asc'
  | 'artist-asc';
type RankingQuickFilter = 'all' | 'rated' | 'starred';

const RANKING_SORT_OPTIONS: { id: RankingSortKey; label: string }[] = [
  { id: 'rating-desc', label: 'Highest Rating (10 → 0)' },
  { id: 'rating-asc', label: 'Lowest Rating (0 → 10)' },
  { id: 'date-desc', label: 'Release Date (Newest)' },
  { id: 'date-asc', label: 'Release Date (Oldest)' },
  { id: 'starred-desc', label: 'Most ★ Starred Songs' },
  { id: 'liked-desc', label: 'Most Liked Songs' },
  { id: 'title-asc', label: 'Album Title (A–Z)' },
  { id: 'artist-asc', label: 'Artist Name (A–Z)' },
];

function ddMmYyyyToIso(val: string): string {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(val.trim());
  if (!m) return '';
  return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
}

function isoToDdMmYyyy(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!m) return '';
  return `${m[3]}/${m[2]}/${m[1]}`;
}

function releaseDateSortKey(val: string): string {
  const trimmed = val.trim();
  if (!trimmed) return '';
  const dmy = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(trimmed);
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  }
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (iso) {
    return `${iso[1]}-${iso[2]}-${iso[3]}`;
  }
  const my = /^(\d{1,2})\/(\d{4})$/.exec(trimmed);
  if (my) {
    return `${my[2]}-${my[1].padStart(2, '0')}-00`;
  }
  const y = /^(\d{4})$/.exec(trimmed);
  if (y) {
    return `${y[1]}-00-00`;
  }
  return '';
}

function isValidReleaseDateInput(val: string): boolean {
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

function parseRatingInput(raw: string): number | undefined {
  const trimmed = raw.trim().replace(',', '.');
  if (!trimmed) return undefined;
  const num = Number(trimmed);
  if (!Number.isFinite(num) || num < 0 || num > 10) return undefined;
  return Math.round(num * 100) / 100;
}

function formatRating(val: number): string {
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

function readCoverFileAsDataUrl(file: File): Promise<string> {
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

function buildAlbumPreview(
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

function buildArtistPreview(albums: string[]): string {
  const valid = albums.map((a) => a.trim()).filter(Boolean);
  const lines = valid.map((a) => `- [[${a}]]`);
  lines.push('- ');
  return lines.join('\n');
}

export function MusicView({
  createAlbumSignal,
  onScheduleListen,
  onCreateListenTask,
}: MusicViewProps) {
  const { searchQuery } = useCalendar();

  const [library, setLibrary] = useState<MusicLibraryState | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const [vaultPathInput, setVaultPathInput] = useState('');
  const [activeTab, setActiveTab] = useState<MusicFilterTab>('albums');
  const [localSearch, setLocalSearch] = useState('');

  // Rankings controls
  const [rankingSort, setRankingSort] = useState<RankingSortKey>('rating-desc');
  const [rankingFilter, setRankingFilter] = useState<RankingQuickFilter>('all');

  // Editor state
  const [editorKind, setEditorKind] = useState<EditorKind>('album');

  // Album editor fields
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

  // Artist editor fields
  const [artistName, setArtistName] = useState('');
  const [artistStatus, setArtistStatus] = useState<'listened' | 'to-listen'>('to-listen');
  const [artistAlbums, setArtistAlbums] = useState<string[]>([]);
  const [newArtistAlbum, setNewArtistAlbum] = useState('');

  const loadLibrary = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/music');
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Failed to read Music folder');
      }
      setLibrary(data as MusicLibraryState);
      setVaultPathInput(data.vaultPath || '');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load Music folder');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadLibrary();
  }, [loadLibrary]);

  const resetAlbumForm = useCallback((presetArtist = '', presetTitle = '') => {
    setEditorKind('album');
    setOriginalAlbumTitle(undefined);
    setAlbumTitle(presetTitle);
    setAlbumArtist(presetArtist);
    setAlbumDate('');
    setAlbumRatingInput('');
    setAlbumCoverUrl(undefined);
    setPendingCoverDataUrl(null);
    setLikedSongs([]);
    setNewSongInput('');
    setNewSongWikilink(false);
    setNewSongStarred(false);
    setBulkPasteOpen(false);
    setBulkPasteText('');
    setErrorMsg(null);
  }, []);

  const resetArtistForm = useCallback(
    (defaultStatus: 'listened' | 'to-listen' = 'to-listen') => {
      setEditorKind('artist');
      setArtistName('');
      setArtistStatus(defaultStatus);
      setArtistAlbums([]);
      setNewArtistAlbum('');
      setErrorMsg(null);
    },
    []
  );

  // Respond when top-bar "New Album" button is clicked
  useEffect(() => {
    if (createAlbumSignal > 0) {
      if (activeTab === 'rankings') {
        setActiveTab('albums');
      }
      resetAlbumForm();
      window.setTimeout(() => {
        document.getElementById('music-album-title-input')?.focus();
      }, 20);
    }
  }, [createAlbumSignal, activeTab, resetAlbumForm]);

  const combinedQuery = (localSearch || searchQuery).trim().toLowerCase();

  const stats = useMemo(() => {
    const artists = library?.artists ?? [];
    const albums = library?.albums ?? [];
    const rated = albums.filter((a) => a.rating !== undefined).length;
    return {
      albums: albums.length,
      rated,
      listened: artists.filter((a) => a.status === 'listened').length,
      toListen: artists.filter((a) => a.status === 'to-listen').length,
    };
  }, [library]);

  const filteredAlbums = useMemo(() => {
    const list = library?.albums ?? [];
    if (!combinedQuery) return list;
    return list.filter(
      (a) =>
        a.title.toLowerCase().includes(combinedQuery) ||
        a.artistName.toLowerCase().includes(combinedQuery) ||
        a.date.toLowerCase().includes(combinedQuery) ||
        a.likedSongs.some((s) => s.title.toLowerCase().includes(combinedQuery))
    );
  }, [library, combinedQuery]);

  const rankedAlbums = useMemo(() => {
    let list = [...filteredAlbums];

    if (rankingFilter === 'rated') {
      list = list.filter((a) => a.rating !== undefined);
    } else if (rankingFilter === 'starred') {
      list = list.filter((a) => a.likedSongs.some((s) => s.starred));
    }

    const starCount = (a: MusicAlbum) =>
      a.likedSongs.filter((s) => s.starred).length;

    const isoDate = (a: MusicAlbum) => releaseDateSortKey(a.date);

    list.sort((a, b) => {
      switch (rankingSort) {
        case 'rating-desc': {
          const ar = a.rating ?? -1;
          const br = b.rating ?? -1;
          if (br !== ar) return br - ar;
          const ds = starCount(b) - starCount(a);
          if (ds !== 0) return ds;
          return a.title.localeCompare(b.title);
        }
        case 'rating-asc': {
          if (a.rating === undefined && b.rating === undefined) {
            return a.title.localeCompare(b.title);
          }
          if (a.rating === undefined) return 1;
          if (b.rating === undefined) return -1;
          if (a.rating !== b.rating) return a.rating - b.rating;
          return a.title.localeCompare(b.title);
        }
        case 'date-desc': {
          const ad = isoDate(a);
          const bd = isoDate(b);
          if (!ad && !bd) return a.title.localeCompare(b.title);
          if (!ad) return 1;
          if (!bd) return -1;
          if (bd !== ad) return bd.localeCompare(ad);
          return (b.rating ?? -1) - (a.rating ?? -1);
        }
        case 'date-asc': {
          const ad = isoDate(a);
          const bd = isoDate(b);
          if (!ad && !bd) return a.title.localeCompare(b.title);
          if (!ad) return 1;
          if (!bd) return -1;
          if (ad !== bd) return ad.localeCompare(bd);
          return a.title.localeCompare(b.title);
        }
        case 'starred-desc': {
          const ds = starCount(b) - starCount(a);
          if (ds !== 0) return ds;
          const dl = b.likedSongs.length - a.likedSongs.length;
          if (dl !== 0) return dl;
          return (b.rating ?? -1) - (a.rating ?? -1);
        }
        case 'liked-desc': {
          const dl = b.likedSongs.length - a.likedSongs.length;
          if (dl !== 0) return dl;
          const ds = starCount(b) - starCount(a);
          if (ds !== 0) return ds;
          return (b.rating ?? -1) - (a.rating ?? -1);
        }
        case 'artist-asc': {
          const cmp = (a.artistName || 'zzz').localeCompare(
            b.artistName || 'zzz'
          );
          if (cmp !== 0) return cmp;
          return (b.rating ?? -1) - (a.rating ?? -1);
        }
        case 'title-asc':
        default:
          return a.title.localeCompare(b.title);
      }
    });

    return list;
  }, [filteredAlbums, rankingFilter, rankingSort]);

  const filteredArtists = useMemo(() => {
    const list = library?.artists ?? [];
    const byStatus =
      activeTab === 'listened'
        ? list.filter((a) => a.status === 'listened' || a.status === 'unlisted')
        : list.filter((a) => a.status === 'to-listen');

    if (!combinedQuery) return byStatus;
    return byStatus.filter(
      (a) =>
        a.name.toLowerCase().includes(combinedQuery) ||
        a.albums.some((alb) => alb.toLowerCase().includes(combinedQuery))
    );
  }, [library, activeTab, combinedQuery]);

  const allArtistNames = useMemo(
    () => (library?.artists ?? []).map((a) => a.name),
    [library]
  );

  function selectAlbumForEdit(album: MusicAlbum, switchToAlbumsTab = false) {
    if (switchToAlbumsTab) {
      setActiveTab('albums');
    }
    setEditorKind('album');
    setOriginalAlbumTitle(album.hasFile ? album.title : undefined);
    setAlbumTitle(album.title);
    setAlbumArtist(album.artistName || '');
    setAlbumDate(album.date || '');
    setAlbumRatingInput(
      album.rating !== undefined ? formatRating(album.rating) : ''
    );
    setAlbumCoverUrl(album.coverUrl);
    setPendingCoverDataUrl(null);
    setLikedSongs(
      album.likedSongs.length > 0
        ? album.likedSongs.map((s) => ({ ...s }))
        : []
    );
    setNewSongInput('');
    setNewSongStarred(false);
    setBulkPasteOpen(false);
    setErrorMsg(null);
  }

  function selectArtistForEdit(artist: MusicArtist) {
    setEditorKind('artist');
    setArtistName(artist.name);
    setArtistStatus(artist.status === 'to-listen' ? 'to-listen' : 'listened');
    setArtistAlbums([...artist.albums]);
    setNewArtistAlbum('');
    setErrorMsg(null);
  }

  async function handleSaveVaultPath(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setErrorMsg(null);
    setStatusNotice(null);
    try {
      const res = await fetch('/api/music/config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ vaultPath: vaultPathInput }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Could not update Music folder path');
      }
      setLibrary(data as MusicLibraryState);
      setVaultPathInput(data.vaultPath || vaultPathInput);
      setStatusNotice('Music folder path updated');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save folder path');
    } finally {
      setSaving(false);
    }
  }

  async function handleInitializeFolders() {
    setSaving(true);
    setErrorMsg(null);
    setStatusNotice(null);
    try {
      const res = await fetch('/api/music/init', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ vaultPath: vaultPathInput }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Could not initialize Music folders');
      }
      setLibrary(data as MusicLibraryState);
      setStatusNotice('Created Obsidian Music index files and subfolders');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to initialize folder');
    } finally {
      setSaving(false);
    }
  }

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

  async function handleSaveAlbum(e: FormEvent) {
    e.preventDefault();
    if (!albumTitle.trim() || !albumArtist.trim()) {
      setErrorMsg('Album title and Artist name are required.');
      return;
    }

    if (!isValidReleaseDateInput(albumDate)) {
      setErrorMsg('Release date must be DD/MM/YYYY, MM/YYYY, or YYYY (or leave blank).');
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
    setStatusNotice(null);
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

      const matched = latestLibrary.albums.find(
        (a) => a.title.toLowerCase() === albumTitle.trim().toLowerCase()
      );
      setLibrary(latestLibrary);
      setAlbumCoverUrl(matched?.coverUrl);
      setOriginalAlbumTitle(albumTitle.trim());
      setStatusNotice(
        `Saved "${albumTitle.trim()}"${
          ratingPayload !== null ? ` (${formatRating(ratingPayload)}/10)` : ''
        } and cross-linked ${albumArtist.trim()}`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save album');
    } finally {
      setSaving(false);
    }
  }

  async function handleSelectCoverFile(file: File | null | undefined) {
    if (!file) return;
    setErrorMsg(null);
    setStatusNotice(null);
    try {
      const dataUrl = await readCoverFileAsDataUrl(file);
      const cleanTitle = albumTitle.trim();
      const isExistingAlbum =
        Boolean(cleanTitle) &&
        Boolean(
          library?.albums.some(
            (a) => a.title.toLowerCase() === cleanTitle.toLowerCase()
          )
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
        setLibrary(nextLib);
        setAlbumCoverUrl(matched?.coverUrl);
        setPendingCoverDataUrl(null);
        setStatusNotice(`Linked cover photo to "${cleanTitle}"`);
      } else {
        setPendingCoverDataUrl(dataUrl);
        setStatusNotice(
          cleanTitle
            ? `Cover photo ready for "${cleanTitle}" — click Save Album to link`
            : 'Cover photo ready — enter album details and save to link'
        );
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
    setStatusNotice(null);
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
      setLibrary(data as MusicLibraryState);
      setAlbumCoverUrl(undefined);
      setStatusNotice(`Removed cover photo from "${targetTitle}"`);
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

  async function handleSaveArtist(e: FormEvent) {
    e.preventDefault();
    if (!artistName.trim()) {
      setErrorMsg('Artist name is required.');
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    setStatusNotice(null);
    try {
      const res = await fetch('/api/music/artists', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: artistName.trim(),
          status: artistStatus,
          albums: artistAlbums.map((a) => a.trim()).filter(Boolean),
          createFile: artistAlbums.length > 0 || artistStatus === 'listened',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Could not write artist markdown');
      }
      setLibrary(data as MusicLibraryState);
      setStatusNotice(
        `Saved "${artistName.trim()}" under ${
          artistStatus === 'listened' ? 'Listened' : 'To Listen'
        }`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save artist');
    } finally {
      setSaving(false);
    }
  }

  async function handlePromoteToListened(artist: MusicArtist) {
    setSaving(true);
    setErrorMsg(null);
    setStatusNotice(null);
    try {
      const res = await fetch('/api/music/artists', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: artist.name,
          status: 'listened',
          albums: artist.albums,
          createFile: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Unable to move artist');
      }
      setLibrary(data as MusicLibraryState);
      setStatusNotice(`Moved "${artist.name}" to Listened`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to move artist');
    } finally {
      setSaving(false);
    }
  }

  const albumPreviewText = useMemo(
    () => buildAlbumPreview(albumDate, albumArtist, albumRatingInput, likedSongs),
    [albumDate, albumArtist, albumRatingInput, likedSongs]
  );

  const artistPreviewText = useMemo(
    () => buildArtistPreview(artistAlbums),
    [artistAlbums]
  );

  const parsedCurrentRating = parseRatingInput(albumRatingInput);
  const starredSongCount = likedSongs.filter((s) => s.starred).length;

  return (
    <div className="h-full flex flex-col bg-[#090D16] overflow-hidden">
      {/* Vault Path Configuration Bar */}
      <div className="shrink-0 px-6 py-3.5 border-b border-white/[0.08] bg-[#0D1320] flex flex-wrap items-center justify-between gap-3">
        <form
          onSubmit={handleSaveVaultPath}
          className="flex-1 min-w-[280px] flex items-center gap-2"
        >
          <div className="flex items-center gap-2 text-xs text-slate-400 shrink-0">
            {library?.exists ? (
              <FolderCheck size={15} className="text-emerald-400" />
            ) : (
              <FolderOpen size={15} className="text-amber-400" />
            )}
            <span className="font-medium text-slate-300">Obsidian Folder</span>
          </div>

          <input
            type="text"
            value={vaultPathInput}
            onChange={(e) => setVaultPathInput(e.target.value)}
            placeholder="C:\Users\YourName\Documents\Obsidian\Music"
            aria-label="Obsidian Music folder path"
            className="flex-1 min-w-0 h-8 px-3 rounded-md bg-[#090D16] border border-white/[0.1] font-mono-tabular text-xs text-slate-200 focus:outline-none focus:border-blue-500"
          />

          <button
            type="submit"
            disabled={saving}
            className="h-8 px-3 rounded-md bg-[#141C2B] hover:bg-[#1C273C] border border-white/[0.08] text-xs font-medium text-slate-200 transition-colors whitespace-nowrap shrink-0"
          >
            Set Folder
          </button>

          <button
            type="button"
            onClick={() => loadLibrary()}
            disabled={loading}
            aria-label="Reload Music folder"
            className="h-8 w-8 flex items-center justify-center rounded-md bg-[#141C2B] hover:bg-[#1C273C] border border-white/[0.08] text-slate-300 hover:text-white transition-colors shrink-0"
          >
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
          </button>
        </form>

        <div className="font-mono-tabular text-xs text-slate-400 flex items-center gap-2 shrink-0">
          <span>{stats.albums} Albums</span>
          <span aria-hidden="true">·</span>
          <span>{stats.rated} Rated</span>
          <span aria-hidden="true">·</span>
          <span>{stats.listened} Listened</span>
          <span aria-hidden="true">·</span>
          <span>{stats.toListen} To Listen</span>
        </div>
      </div>

      {/* Vault Connection Notice / Folder Initialization */}
      {library && !library.exists && (
        <div className="shrink-0 mx-6 mt-4 p-4 rounded-xl bg-[#111827] border border-amber-500/30 flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <p className="text-xs font-semibold text-amber-200">
              Obsidian Music folder not accessible on this host
            </p>
            <p className="text-xs text-slate-400">
              {library.error ||
                'Verify the Windows folder path above, or create the folder structure in your target path.'}
            </p>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={handleInitializeFolders}
            className="px-3.5 py-2 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/35 text-xs font-semibold text-amber-200 transition-colors whitespace-nowrap shrink-0"
          >
            Initialize Folder Structure
          </button>
        </div>
      )}

      {/* Alerts */}
      {(errorMsg || statusNotice) && (
        <div className="shrink-0 px-6 pt-3">
          {errorMsg ? (
            <div className="px-3.5 py-2 rounded-lg bg-rose-500/15 border border-rose-400/35 text-xs text-rose-200">
              {errorMsg}
            </div>
          ) : (
            <div className="px-3.5 py-2 rounded-lg bg-emerald-500/15 border border-emerald-400/35 text-xs text-emerald-200">
              {statusNotice}
            </div>
          )}
        </div>
      )}

      {/* Sub-navigation bar when in Rankings mode vs Split Browser+Editor */}
      {activeTab === 'rankings' ? (
        <div className="flex-1 min-h-0 p-6 flex flex-col overflow-hidden">
          <div className="flex-1 min-h-0 flex flex-col rounded-xl bg-[#0D1320] border border-white/[0.08] overflow-hidden">
            {/* Rankings Header & Controls */}
            <div className="shrink-0 px-5 py-3.5 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <div
                  role="tablist"
                  aria-label="Music sections"
                  className="flex items-center p-0.5 rounded-lg bg-[#090D16] border border-white/[0.08]"
                >
                  {(
                    [
                      { id: 'albums', label: 'Albums' },
                      { id: 'listened', label: 'Listened' },
                      { id: 'to-listen', label: 'To Listen' },
                      { id: 'rankings', label: 'Rankings' },
                    ] as { id: MusicFilterTab; label: string }[]
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      role="tab"
                      aria-selected={activeTab === t.id}
                      onClick={() => setActiveTab(t.id)}
                      className={`px-3 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        activeTab === t.id
                          ? 'bg-blue-600 text-white'
                          : 'text-slate-400 hover:text-slate-100'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center p-0.5 rounded-lg bg-[#090D16] border border-white/[0.08]">
                  {(
                    [
                      { id: 'all', label: 'All' },
                      { id: 'rated', label: 'Rated' },
                      { id: 'starred', label: 'Has ★' },
                    ] as { id: RankingQuickFilter; label: string }[]
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setRankingFilter(f.id)}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        rankingFilter === f.id
                          ? 'bg-[#1C273C] text-white'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative w-56">
                  <Search
                    size={13}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none"
                  />
                  <input
                    type="search"
                    value={localSearch}
                    onChange={(e) => setLocalSearch(e.target.value)}
                    placeholder="Filter rankings..."
                    className="w-full h-8 pl-8 pr-3 rounded-lg bg-[#090D16] border border-white/[0.08] text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div className="flex items-center gap-1.5">
                  <ArrowUpDown size={13} className="text-slate-400" />
                  <select
                    aria-label="Order albums by"
                    value={rankingSort}
                    onChange={(e) => setRankingSort(e.target.value as RankingSortKey)}
                    className="h-8 px-2.5 rounded-lg bg-[#090D16] border border-white/[0.1] text-xs text-slate-100 focus:outline-none focus:border-blue-500"
                  >
                    {RANKING_SORT_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* Table Column Header */}
            <div className="shrink-0 px-5 py-2.5 border-b border-white/[0.06] bg-[#0B101B] grid grid-cols-12 gap-3 text-[11px] font-medium text-slate-400">
              <div className="col-span-1">#</div>
              <div className="col-span-4">Album & Starred Favourites</div>
              <div className="col-span-2">Artist</div>
              <div className="col-span-2">Release Date</div>
              <div className="col-span-1 text-right">Tracks</div>
              <div className="col-span-1 text-right">Rating</div>
              <div className="col-span-1 text-right">Actions</div>
            </div>

            {/* Ordered Albums List */}
            <div className="flex-1 overflow-y-auto divide-y divide-white/[0.05]">
              {loading ? (
                <div className="p-5 space-y-2.5">
                  {Array.from({ length: 6 }, (_, i) => (
                    <div
                      key={i}
                      className="h-12 rounded-lg bg-[#141C2B]/70 animate-pulse"
                    />
                  ))}
                </div>
              ) : rankedAlbums.length === 0 ? (
                <div className="p-10 text-center space-y-2">
                  <p className="text-sm text-slate-300 font-medium">
                    No albums match this filter
                  </p>
                  <p className="text-xs text-slate-500">
                    Adjust your filter or rate an album in the template editor.
                  </p>
                </div>
              ) : (
                rankedAlbums.map((album, idx) => {
                  const starredTracks = album.likedSongs.filter((s) => s.starred);
                  return (
                    <div
                      key={album.id}
                      className="px-5 py-3 grid grid-cols-12 gap-3 items-center hover:bg-white/[0.03] transition-colors"
                    >
                      <div className="col-span-1 font-mono-tabular text-xs text-slate-500">
                        {String(idx + 1).padStart(2, '0')}
                      </div>

                      <div className="col-span-4 min-w-0 flex items-center gap-3">
                        {album.coverUrl ? (
                          <img
                            src={album.coverUrl}
                            alt={`${album.title} cover`}
                            className="w-9 h-9 rounded-md object-cover border border-white/[0.12] shrink-0 bg-[#090D16]"
                          />
                        ) : (
                          <div className="w-9 h-9 rounded-md border border-white/[0.08] bg-[#090D16] flex items-center justify-center text-slate-600 shrink-0">
                            <Disc3 size={15} />
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <button
                            type="button"
                            onClick={() => selectAlbumForEdit(album, true)}
                            className="text-sm font-medium text-slate-100 hover:text-blue-300 truncate block text-left w-full"
                          >
                            {album.title}
                          </button>
                          {starredTracks.length > 0 && (
                            <div className="text-xs text-amber-300/90 truncate mt-0.5">
                              ★ {starredTracks.map((s) => s.title).join(' · ')}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="col-span-2 text-xs text-slate-300 truncate">
                        {album.artistName || '—'}
                      </div>

                      <div className="col-span-2 font-mono-tabular text-xs text-slate-400">
                        {album.date || '—'}
                      </div>

                      <div className="col-span-1 text-right font-mono-tabular text-xs text-slate-400">
                        {starredTracks.length > 0 && (
                          <span className="text-amber-300 mr-1.5">
                            {starredTracks.length}★
                          </span>
                        )}
                        <span>{album.likedSongs.length}</span>
                      </div>

                      <div className="col-span-1 text-right font-mono-tabular text-xs font-semibold">
                        {album.rating !== undefined ? (
                          <span
                            className={
                              album.rating >= 8
                                ? 'text-emerald-300'
                                : album.rating >= 5
                                  ? 'text-amber-300'
                                  : 'text-rose-300'
                            }
                          >
                            {formatRating(album.rating)}/10
                          </span>
                        ) : (
                          <span className="text-slate-600">—</span>
                        )}
                      </div>

                      <div className="col-span-1 flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => selectAlbumForEdit(album, true)}
                          title="Edit rating and starred songs"
                          className="px-2 py-1 rounded text-[11px] font-medium text-blue-300 bg-blue-500/10 hover:bg-blue-500/20"
                        >
                          Rate
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onScheduleListen({
                              title: `Listen: ${album.title}`,
                              description: album.artistName
                                ? `Album by ${album.artistName}`
                                : 'Obsidian Music session',
                            })
                          }
                          title="Schedule listening session"
                          className="p-1 rounded text-slate-400 hover:text-blue-300 hover:bg-blue-500/15"
                        >
                          <CalendarPlus size={13} />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      ) : (
        /* Main Split Body (Albums | Listened | To Listen + Template Editor) */
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-5 p-6 overflow-hidden">
          {/* Left: Obsidian Library Browser */}
          <section className="lg:col-span-5 flex flex-col min-h-0 rounded-xl bg-[#0D1320] border border-white/[0.08] overflow-hidden">
            <div className="shrink-0 p-3.5 border-b border-white/[0.08] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div
                  role="tablist"
                  aria-label="Music sections"
                  className="flex items-center p-0.5 rounded-lg bg-[#090D16] border border-white/[0.08]"
                >
                  {(
                    [
                      { id: 'albums', label: 'Albums' },
                      { id: 'listened', label: 'Listened' },
                      { id: 'to-listen', label: 'To Listen' },
                      { id: 'rankings', label: 'Rankings' },
                    ] as { id: MusicFilterTab; label: string }[]
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      role="tab"
                      aria-selected={activeTab === t.id}
                      onClick={() => setActiveTab(t.id)}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        activeTab === t.id
                          ? 'bg-blue-600 text-white'
                          : 'text-slate-400 hover:text-slate-100'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => resetAlbumForm()}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white whitespace-nowrap shrink-0"
                  >
                    <Plus size={12} />
                    <span>Album</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      resetArtistForm(
                        activeTab === 'to-listen' ? 'to-listen' : 'listened'
                      )
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#141C2B] hover:bg-[#1C273C] border border-white/[0.08] text-xs font-medium text-slate-200 whitespace-nowrap shrink-0"
                  >
                    <UserPlus size={12} />
                    <span>Artist</span>
                  </button>
                </div>
              </div>

              <div className="relative">
                <Search
                  size={13}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none"
                />
                <input
                  type="search"
                  value={localSearch}
                  onChange={(e) => setLocalSearch(e.target.value)}
                  placeholder="Filter albums, artists, or liked songs..."
                  className="w-full h-8 pl-8 pr-3 rounded-lg bg-[#090D16] border border-white/[0.08] text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-white/[0.05]">
              {loading ? (
                <div className="p-4 space-y-2.5">
                  {Array.from({ length: 6 }, (_, i) => (
                    <div
                      key={i}
                      className="h-12 rounded-lg bg-[#141C2B]/70 animate-pulse"
                    />
                  ))}
                </div>
              ) : activeTab === 'albums' ? (
                filteredAlbums.length === 0 ? (
                  <div className="p-8 text-center space-y-2">
                    <p className="text-xs text-slate-400">
                      No matching albums found.
                    </p>
                    <button
                      type="button"
                      onClick={() => resetAlbumForm()}
                      className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white"
                    >
                      Create First Album Note
                    </button>
                  </div>
                ) : (
                  filteredAlbums.map((album) => {
                    const selected =
                      editorKind === 'album' &&
                      albumTitle.trim().toLowerCase() === album.title.toLowerCase();
                    const stars = album.likedSongs.filter((s) => s.starred).length;
                    return (
                      <div
                        key={album.id}
                        className={`group px-4 py-3 flex items-center justify-between gap-3 transition-colors ${
                          selected ? 'bg-blue-500/10' : 'hover:bg-white/[0.03]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => selectAlbumForEdit(album)}
                          className="flex-1 min-w-0 text-left flex items-center gap-3"
                        >
                          {album.coverUrl ? (
                            <img
                              src={album.coverUrl}
                              alt={`${album.title} cover`}
                              className="w-10 h-10 rounded-md object-cover border border-white/[0.12] shrink-0 bg-[#090D16]"
                            />
                          ) : (
                            <div className="w-10 h-10 rounded-md border border-white/[0.08] bg-[#090D16] flex items-center justify-center text-slate-600 shrink-0">
                              <Disc3 size={16} />
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="text-sm font-medium text-slate-100 truncate">
                                {album.title}
                              </span>
                              {album.rating !== undefined && (
                                <span className="font-mono-tabular text-xs font-semibold text-emerald-300 shrink-0">
                                  {formatRating(album.rating)}/10
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-slate-400 flex items-center gap-1.5 truncate mt-0.5 font-mono-tabular">
                              <span title="Release date">{album.date || 'No release date'}</span>
                              <span aria-hidden="true">·</span>
                              <span className="font-sans text-slate-300 truncate">
                                {album.artistName || 'Unassigned artist'}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>
                                {album.hasFile
                                  ? `${album.likedSongs.length} liked`
                                  : 'Index only'}
                              </span>
                              {stars > 0 && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="text-amber-300">{stars}★</span>
                                </>
                              )}
                            </div>
                          </div>
                        </button>

                        <div className="flex items-center gap-1 shrink-0 opacity-85 group-hover:opacity-100">
                          <button
                            type="button"
                            onClick={() =>
                              onScheduleListen({
                                title: `Listen: ${album.title}`,
                                description: album.artistName
                                  ? `Album by ${album.artistName}`
                                  : 'Obsidian Music listening session',
                              })
                            }
                            title="Schedule listening session on Calendar"
                            aria-label={`Schedule ${album.title}`}
                            className="p-1.5 rounded-md text-slate-400 hover:text-blue-300 hover:bg-blue-500/15 transition-colors"
                          >
                            <CalendarPlus size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onCreateListenTask({
                                title: `Listen to ${album.title}`,
                                description: album.artistName
                                  ? `Obsidian album by [[${album.artistName}]]`
                                  : 'Obsidian Music album',
                                labels: ['Music'],
                              })
                            }
                            title="Add listening task to To-Do"
                            aria-label={`Add task for ${album.title}`}
                            className="p-1.5 rounded-md text-slate-400 hover:text-emerald-300 hover:bg-emerald-500/15 transition-colors"
                          >
                            <CheckSquare size={14} />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )
              ) : filteredArtists.length === 0 ? (
                <div className="p-8 text-center space-y-2">
                  <p className="text-xs text-slate-400">
                    No artists found in this list.
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      resetArtistForm(
                        activeTab === 'to-listen' ? 'to-listen' : 'listened'
                      )
                    }
                    className="px-3 py-1.5 rounded-lg bg-[#141C2B] hover:bg-[#1C273C] border border-white/[0.1] text-xs font-semibold text-slate-200"
                  >
                    Add Artist
                  </button>
                </div>
              ) : (
                filteredArtists.map((artist) => {
                  const selected =
                    editorKind === 'artist' &&
                    artistName.trim().toLowerCase() === artist.name.toLowerCase();
                  return (
                    <div
                      key={artist.id}
                      className={`group px-4 py-3 flex items-center justify-between gap-3 transition-colors ${
                        selected ? 'bg-blue-500/10' : 'hover:bg-white/[0.03]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => selectArtistForEdit(artist)}
                        className="flex-1 min-w-0 text-left"
                      >
                        <div className="text-sm font-medium text-slate-100 truncate">
                          {artist.name}
                        </div>
                        <div className="font-mono-tabular text-xs text-slate-400 flex items-center gap-1.5 mt-0.5">
                          <span>{artist.albums.length} albums</span>
                          <span aria-hidden="true">·</span>
                          <span>{artist.hasFile ? 'Note ready' : 'Index link only'}</span>
                        </div>
                      </button>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => resetAlbumForm(artist.name, '')}
                          title="Log new album for this artist"
                          className="px-2 py-1 rounded text-[11px] font-medium text-blue-300 bg-blue-500/10 hover:bg-blue-500/20 transition-colors whitespace-nowrap"
                        >
                          + Album
                        </button>
                        {artist.status === 'to-listen' && (
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => handlePromoteToListened(artist)}
                            title="Move from To Listen to Listened"
                            className="p-1.5 rounded-md text-slate-400 hover:text-emerald-300 hover:bg-emerald-500/15 transition-colors"
                          >
                            <ArrowRight size={14} />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            onScheduleListen({
                              title: `Listen: ${artist.name}`,
                              description: `Explore artist [[${artist.name}]]`,
                            })
                          }
                          title="Schedule listening session on Calendar"
                          className="p-1.5 rounded-md text-slate-400 hover:text-blue-300 hover:bg-blue-500/15 transition-colors"
                        >
                          <CalendarPlus size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onCreateListenTask({
                              title: `Listen to ${artist.name}`,
                              description: `From Obsidian Music (${
                                artist.status === 'to-listen' ? 'To Listen' : 'Listened'
                              })`,
                              labels: ['Music'],
                            })
                          }
                          title="Create listening task"
                          className="p-1.5 rounded-md text-slate-400 hover:text-emerald-300 hover:bg-emerald-500/15 transition-colors"
                        >
                          <CheckSquare size={14} />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </section>

          {/* Right: Template Builder & Live Markdown Preview */}
          <section className="lg:col-span-7 flex flex-col min-h-0 rounded-xl bg-[#0D1320] border border-white/[0.08] overflow-hidden">
            <div className="shrink-0 px-5 py-3.5 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <div
                  role="tablist"
                  aria-label="Template mode"
                  className="flex items-center p-0.5 rounded-lg bg-[#090D16] border border-white/[0.08]"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={editorKind === 'album'}
                    onClick={() => setEditorKind('album')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      editorKind === 'album'
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-400 hover:text-slate-100'
                    }`}
                  >
                    <Disc3 size={13} />
                    <span>Album Template</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={editorKind === 'artist'}
                    onClick={() => setEditorKind('artist')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      editorKind === 'artist'
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-400 hover:text-slate-100'
                    }`}
                  >
                    <Users size={13} />
                    <span>Artist Template</span>
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {editorKind === 'album' && albumTitle.trim() && (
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
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-[#141C2B] hover:bg-[#1C273C] border border-white/[0.08] text-xs text-slate-200 whitespace-nowrap shrink-0"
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
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-[#141C2B] hover:bg-[#1C273C] border border-white/[0.08] text-xs text-slate-200 whitespace-nowrap shrink-0"
                    >
                      <CheckSquare size={13} />
                      <span>Add Task</span>
                    </button>
                  </>
                )}
                {editorKind === 'artist' && artistName.trim() && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        onScheduleListen({
                          title: `Listen: ${artistName.trim()}`,
                          description: `Obsidian Artist (${
                            artistStatus === 'to-listen' ? 'To Listen' : 'Listened'
                          })`,
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-[#141C2B] hover:bg-[#1C273C] border border-white/[0.08] text-xs text-slate-200 whitespace-nowrap shrink-0"
                    >
                      <CalendarPlus size={13} />
                      <span>Schedule Listen</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onCreateListenTask({
                          title: `Listen to ${artistName.trim()}`,
                          description: `Obsidian Artist (${
                            artistStatus === 'to-listen' ? 'To Listen' : 'Listened'
                          })`,
                          labels: ['Music'],
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-[#141C2B] hover:bg-[#1C273C] border border-white/[0.08] text-xs text-slate-200 whitespace-nowrap shrink-0"
                    >
                      <CheckSquare size={13} />
                      <span>Add Task</span>
                    </button>
                  </>
                )}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-5">
              {editorKind === 'album' ? (
                <form onSubmit={handleSaveAlbum} className="space-y-5">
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
                        className={`group relative w-24 h-24 rounded-xl overflow-hidden border transition-all flex items-center justify-center bg-[#090D16] ${
                          isDraggingCover
                            ? 'border-blue-400 ring-2 ring-blue-500/30'
                            : 'border-white/[0.12] hover:border-blue-400/60'
                        }`}
                      >
                        {pendingCoverDataUrl || albumCoverUrl ? (
                          <>
                            <img
                              src={pendingCoverDataUrl || albumCoverUrl}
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
                            <ImagePlus size={20} />
                            <span className="text-[10px] font-medium leading-tight">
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
                          className="px-2 py-1 rounded-md bg-[#141C2B] hover:bg-[#1C273C] border border-white/[0.08] text-[11px] font-medium text-slate-200 transition-colors"
                        >
                          {pendingCoverDataUrl || albumCoverUrl ? 'Change' : 'Upload Photo'}
                        </button>
                        {(pendingCoverDataUrl || albumCoverUrl) && (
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
                          htmlFor="music-album-title-input"
                          className="block text-xs font-medium text-slate-300 mb-1.5"
                        >
                          Album Title
                        </label>
                        <input
                          id="music-album-title-input"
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
                          htmlFor="music-album-artist-input"
                          className="block text-xs font-medium text-slate-300 mb-1.5"
                        >
                          Artist
                        </label>
                        <input
                          id="music-album-artist-input"
                          type="text"
                          list="tempo-music-artist-suggestions"
                          maxLength={140}
                          value={albumArtist}
                          onChange={(e) => setAlbumArtist(e.target.value)}
                          placeholder="The Zeros"
                          className="w-full h-10 px-3 rounded-lg bg-[#090D16] border border-white/[0.1] text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
                        />
                        <datalist id="tempo-music-artist-suggestions">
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
                        htmlFor="music-album-date-input"
                        className="block text-xs font-medium text-slate-300 mb-1.5"
                      >
                        Release Date (DD/MM/YYYY or YYYY)
                      </label>
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          id="music-album-date-input"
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
                        htmlFor="music-album-rating-input"
                        className="block text-xs font-medium text-slate-300 mb-1.5"
                      >
                        Rating (0 – 10)
                      </label>
                      <div className="flex items-center gap-2.5">
                        <input
                          id="music-album-rating-input"
                          type="number"
                          min={0}
                          max={10}
                          step="any"
                          value={albumRatingInput}
                          onChange={(e) => setAlbumRatingInput(e.target.value)}
                          placeholder="8.5"
                          className="w-20 h-9 px-2.5 rounded-lg bg-[#090D16] border border-white/[0.1] font-mono-tabular text-xs text-slate-100 focus:outline-none focus:border-blue-500"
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
                                setLikedSongs((prev) =>
                                  prev.filter((_, i) => i !== idx)
                                )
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

                  <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-white/[0.08]">
                    <button
                      type="button"
                      onClick={() => resetAlbumForm()}
                      className="px-4 py-2 rounded-lg text-xs font-medium text-slate-300 hover:text-white hover:bg-white/[0.06]"
                    >
                      Clear Form
                    </button>
                    <button
                      type="submit"
                      disabled={saving || !library?.exists}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-xs font-semibold text-white transition-colors"
                    >
                      <Save size={14} />
                      <span>
                        {saving ? 'Writing Markdown...' : 'Save Album & Cross-Link'}
                      </span>
                    </button>
                  </div>
                </form>
              ) : (
                <form onSubmit={handleSaveArtist} className="space-y-5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="music-artist-name-input"
                        className="block text-xs font-medium text-slate-300 mb-1.5"
                      >
                        Artist Name
                      </label>
                      <input
                        id="music-artist-name-input"
                        type="text"
                        maxLength={140}
                        value={artistName}
                        onChange={(e) => setArtistName(e.target.value)}
                        placeholder="Bea Miller"
                        className="w-full h-10 px-3 rounded-lg bg-[#090D16] border border-white/[0.1] text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1.5">
                        Section in Artists.md
                      </label>
                      <div className="flex items-center p-1 rounded-lg bg-[#090D16] border border-white/[0.1] h-10">
                        <button
                          type="button"
                          onClick={() => setArtistStatus('listened')}
                          className={`flex-1 h-full rounded-md text-xs font-medium transition-colors ${
                            artistStatus === 'listened'
                              ? 'bg-blue-600 text-white'
                              : 'text-slate-400 hover:text-slate-100'
                          }`}
                        >
                          ### Listened
                        </button>
                        <button
                          type="button"
                          onClick={() => setArtistStatus('to-listen')}
                          className={`flex-1 h-full rounded-md text-xs font-medium transition-colors ${
                            artistStatus === 'to-listen'
                              ? 'bg-blue-600 text-white'
                              : 'text-slate-400 hover:text-slate-100'
                          }`}
                        >
                          ### To Listen
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="p-4 rounded-xl bg-[#090D16] border border-white/[0.08] space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-slate-200">
                        Albums in Artists/{artistName.trim() || '<Artist>'}.md
                      </span>
                      <span className="font-mono-tabular text-xs text-slate-500">
                        {artistAlbums.length} linked
                      </span>
                    </div>

                    {artistAlbums.length > 0 && (
                      <ul className="space-y-1.5">
                        {artistAlbums.map((alb, idx) => (
                          <li key={idx} className="flex items-center gap-2">
                            <input
                              type="text"
                              value={alb}
                              onChange={(e) =>
                                setArtistAlbums((prev) =>
                                  prev.map((x, i) => (i === idx ? e.target.value : x))
                                )
                              }
                              className="flex-1 h-8 px-2.5 rounded-md bg-[#111827] border border-white/[0.08] text-xs text-slate-100"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                const existingAlbum = library?.albums.find(
                                  (item) =>
                                    item.title.toLowerCase() ===
                                    alb.trim().toLowerCase()
                                );
                                if (existingAlbum) {
                                  selectAlbumForEdit(existingAlbum);
                                } else {
                                  resetAlbumForm(artistName.trim(), alb.trim());
                                }
                              }}
                              className="h-8 px-2.5 rounded-md bg-[#141C2B] hover:bg-[#1C273C] border border-white/[0.08] text-[11px] text-blue-300 shrink-0"
                            >
                              Edit Album
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setArtistAlbums((prev) =>
                                  prev.filter((_, i) => i !== idx)
                                )
                              }
                              aria-label="Remove album link"
                              className="p-1.5 text-slate-500 hover:text-rose-300 shrink-0"
                            >
                              <Trash2 size={13} />
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}

                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={newArtistAlbum}
                        onChange={(e) => setNewArtistAlbum(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            const clean = newArtistAlbum.trim();
                            if (clean) {
                              setArtistAlbums((prev) => [...prev, clean]);
                              setNewArtistAlbum('');
                            }
                          }
                        }}
                        placeholder="Add [[Album]] link..."
                        className="flex-1 h-8 px-2.5 rounded-md bg-[#111827] border border-white/[0.08] text-xs text-slate-100 placeholder:text-slate-500"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const clean = newArtistAlbum.trim();
                          if (clean) {
                            setArtistAlbums((prev) => [...prev, clean]);
                            setNewArtistAlbum('');
                          }
                        }}
                        className="h-8 px-3 rounded-md bg-[#141C2B] hover:bg-[#1C273C] border border-white/[0.08] text-xs font-medium text-slate-200 inline-flex items-center gap-1"
                      >
                        <Plus size={12} />
                        <span>Add</span>
                      </button>
                    </div>
                  </div>

                  <div className="p-3.5 rounded-xl bg-[#090D16] border border-white/[0.08] space-y-2">
                    <div className="text-xs font-medium text-slate-300">
                      Markdown Preview ({artistName.trim() || 'Artist'}.md)
                    </div>
                    <pre className="font-mono-tabular text-xs text-slate-300 whitespace-pre-wrap leading-relaxed">
                      {artistPreviewText}
                    </pre>
                  </div>

                  <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-white/[0.08]">
                    <button
                      type="button"
                      onClick={() => resetArtistForm()}
                      className="px-4 py-2 rounded-lg text-xs font-medium text-slate-300 hover:text-white hover:bg-white/[0.06]"
                    >
                      Clear Form
                    </button>
                    <button
                      type="submit"
                      disabled={saving || !library?.exists}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-xs font-semibold text-white transition-colors"
                    >
                      <Save size={14} />
                      <span>{saving ? 'Saving...' : 'Save Artist'}</span>
                    </button>
                  </div>
                </form>
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

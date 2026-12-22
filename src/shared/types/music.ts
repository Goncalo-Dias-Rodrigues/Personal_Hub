export type MusicArtistStatus = 'listened' | 'to-listen' | 'unlisted';

export interface MusicLikedSong {
  title: string;
  wikilink: boolean;
  starred?: boolean;
}

export interface MusicAlbum {
  id: string;
  title: string;
  fileName: string;
  date: string; // Release date (DD/MM/YYYY, MM/YYYY, or YYYY)
  artistName: string;
  rating?: number; // 0..10
  likedSongs: MusicLikedSong[];
  inIndex: boolean;
  hasFile: boolean;
  rawContent: string;
  updatedAt?: string;
  coverUrl?: string;
}

export interface MusicArtist {
  id: string;
  name: string;
  fileName: string;
  status: MusicArtistStatus;
  albums: string[];
  inIndex: boolean;
  hasFile: boolean;
  rawContent: string;
  updatedAt?: string;
}

export interface MusicLibraryState {
  vaultPath: string;
  defaultVaultPath: string;
  exists: boolean;
  hasArtistsIndex: boolean;
  hasAlbumsIndex: boolean;
  hasArtistsDir: boolean;
  hasAlbumsDir: boolean;
  error?: string;
  artists: MusicArtist[];
  albums: MusicAlbum[];
}

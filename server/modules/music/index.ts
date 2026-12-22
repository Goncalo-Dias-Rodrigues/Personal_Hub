export {
  COVER_FILENAME_RE,
  DEFAULT_MUSIC_VAULT_PATH,
  MAX_COVER_IMAGE_BYTES,
  attachAlbumCovers,
  coverMimeFromFilename,
  detectImageExtensionFromBuffer,
  sanitizeAlbumCoversMap,
  sanitizeObsidianName,
} from './musicCoverService.ts';
export {
  assertInsideVaultDir,
  formatAlbumMarkdown,
  formatArtistMarkdown,
  initializeMusicVaultStructure,
  isValidDisplayDate,
  normalizeAlbumRating,
  parseNormalizedReleaseDate,
  readMusicLibrary,
  sanitizeVaultPath,
  saveAlbumToVault,
  saveArtistToVault,
  toSafeMarkdownBaseName,
  type SaveAlbumInput,
  type SaveArtistInput,
} from './musicVault.ts';
export { createMusicRouter } from './musicRoutes.ts';


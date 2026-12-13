import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const rootDir = process.cwd();
const sourceLogo = path.resolve(rootDir, 'src', 'assets', 'images', 'tempo_app_icon_1796648358134.png');
const outDir = path.resolve(rootDir, 'electron', 'assets');
const publicFavicon = path.resolve(rootDir, 'public', 'tempo-icon.png');

if (!fs.existsSync(sourceLogo)) {
  console.error(`Source logo not found: ${sourceLogo}`);
  process.exit(1);
}

fs.mkdirSync(outDir, { recursive: true });

function runImageMagick(args) {
  for (const bin of ['magick', 'convert']) {
    try {
      execFileSync(bin, args, { stdio: 'inherit' });
      return true;
    } catch {
      // try next binary
    }
  }
  return false;
}

const ok =
  runImageMagick([sourceLogo, '-alpha', 'set', '-resize', '512x512', '-strip', path.join(outDir, 'icon.png')]) &&
  runImageMagick([
    sourceLogo,
    '-alpha',
    'set',
    '-define',
    'icon:auto-resize=256,128,64,48,32,16',
    '-strip',
    path.join(outDir, 'icon.ico'),
  ]) &&
  runImageMagick([sourceLogo, '-alpha', 'set', '-resize', '128x128', '-strip', publicFavicon]);

if (!ok) {
  console.warn('ImageMagick (magick/convert) not found; keeping existing electron/assets/icon.* files.');
  process.exit(0);
}

console.log('Generated electron/assets/icon.png, electron/assets/icon.ico, and public/tempo-icon.png');

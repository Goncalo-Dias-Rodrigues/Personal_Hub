import type { AppThemeId } from '../types/calendar';

export type PastelThemeId = AppThemeId;

export interface PastelThemeDefinition {
  id: PastelThemeId;
  name: string;
  subtitle: string;
  canvas: string;
  surface1: string;
  surface2: string;
  surface3: string;
  surface4: string;
  surfaceHover: string;
  accent: string;
  accentHover: string;
  accentSecondary: string;
  accentMuted: string;
  accentText: string;
}

export const PASTEL_DARK_THEMES: PastelThemeDefinition[] = [
  {
    id: 'midnight-blue',
    name: 'Pastel Dark Blue',
    subtitle: 'Cool midnight canvas with soft sky accents',
    canvas: '#090D16',
    surface1: '#0B101B',
    surface2: '#0D1320',
    surface3: '#111827',
    surface4: '#141C2B',
    surfaceHover: '#1C273C',
    accent: '#2563EB',
    accentHover: '#3B82F6',
    accentSecondary: '#60A5FA',
    accentMuted: '#93C5FD',
    accentText: '#BFDBFE',
  },
  {
    id: 'lavender-dusk',
    name: 'Pastel Dark Lavender',
    subtitle: 'Deep twilight plum with muted lilac highlights',
    canvas: '#0D0A16',
    surface1: '#110D1C',
    surface2: '#141023',
    surface3: '#1A142D',
    surface4: '#201937',
    surfaceHover: '#2B224A',
    accent: '#6D5BD0',
    accentHover: '#7E6EE2',
    accentSecondary: '#A78BFA',
    accentMuted: '#C4B5FD',
    accentText: '#DDD6FE',
  },
  {
    id: 'sage-forest',
    name: 'Pastel Dark Sage',
    subtitle: 'Deep moss slate with calm mint accents',
    canvas: '#08120E',
    surface1: '#0A1612',
    surface2: '#0D1C17',
    surface3: '#11241E',
    surface4: '#162D25',
    surfaceHover: '#1E3C31',
    accent: '#248263',
    accentHover: '#2E9A76',
    accentSecondary: '#6EE7B7',
    accentMuted: '#86EFAC',
    accentText: '#BBF7D0',
  },
  {
    id: 'rose-plum',
    name: 'Pastel Dark Rose',
    subtitle: 'Muted cocoa-berry with soft blush highlights',
    canvas: '#150A10',
    surface1: '#1A0D14',
    surface2: '#201019',
    surface3: '#281520',
    surface4: '#311A27',
    surfaceHover: '#402233',
    accent: '#B94B73',
    accentHover: '#CC5E87',
    accentSecondary: '#F472B6',
    accentMuted: '#F9A8D4',
    accentText: '#FBCFE8',
  },
  {
    id: 'peach-sand',
    name: 'Pastel Dark Peach',
    subtitle: 'Warm espresso dark with soft amber-peach tones',
    canvas: '#130E09',
    surface1: '#18120B',
    surface2: '#1E170F',
    surface3: '#261D13',
    surface4: '#2E2317',
    surfaceHover: '#3D2E1E',
    accent: '#B77232',
    accentHover: '#CA8442',
    accentSecondary: '#FBBF24',
    accentMuted: '#FCD34D',
    accentText: '#FDE68A',
  },
  {
    id: 'mist-teal',
    name: 'Pastel Dark Mist',
    subtitle: 'Oceanic charcoal with soft seafoam cyan',
    canvas: '#081116',
    surface1: '#0A151B',
    surface2: '#0D1A22',
    surface3: '#11212B',
    surface4: '#152935',
    surfaceHover: '#1D3747',
    accent: '#1F8194',
    accentHover: '#2896AB',
    accentSecondary: '#22D3EE',
    accentMuted: '#67E8F9',
    accentText: '#A5F3FC',
  },
];

const THEME_STORAGE_KEY = 'tempo-color-theme';
const HOBBY_THEME_STORAGE_KEY = 'tempo-hobby-color-theme';
const APP_MODE_STORAGE_KEY = 'tempo-app-mode';

export function isPastelThemeId(value: string | null): value is PastelThemeId {
  return PASTEL_DARK_THEMES.some((t) => t.id === value);
}

export function getSavedThemeId(): PastelThemeId {
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (isPastelThemeId(saved)) {
      return saved;
    }
  } catch {
    // Ignore storage errors
  }
  return 'midnight-blue';
}

export function getSavedHobbyThemeId(): PastelThemeId {
  try {
    const saved = window.localStorage.getItem(HOBBY_THEME_STORAGE_KEY);
    if (isPastelThemeId(saved)) {
      return saved;
    }
  } catch {
    // Ignore storage errors
  }
  return 'lavender-dusk';
}

export function getSavedAppMode(): 'work' | 'hobby' {
  try {
    const saved = window.localStorage.getItem(APP_MODE_STORAGE_KEY);
    if (saved === 'hobby' || saved === 'work') {
      return saved;
    }
  } catch {
    // Ignore storage errors
  }
  return 'work';
}

export function applyThemeToDocument(themeId: PastelThemeId): void {
  if (typeof document === 'undefined') return;
  const theme =
    PASTEL_DARK_THEMES.find((t) => t.id === themeId) ?? PASTEL_DARK_THEMES[0];
  const root = document.documentElement;
  root.dataset.theme = theme.id;
  root.style.setProperty('--theme-canvas', theme.canvas);
  root.style.setProperty('--theme-surface-1', theme.surface1);
  root.style.setProperty('--theme-surface-2', theme.surface2);
  root.style.setProperty('--theme-surface-3', theme.surface3);
  root.style.setProperty('--theme-surface-4', theme.surface4);
  root.style.setProperty('--theme-surface-hover', theme.surfaceHover);
  root.style.setProperty('--theme-accent', theme.accent);
  root.style.setProperty('--theme-accent-hover', theme.accentHover);
  root.style.setProperty('--theme-accent-secondary', theme.accentSecondary);
  root.style.setProperty('--theme-accent-muted', theme.accentMuted);
  root.style.setProperty('--theme-accent-text', theme.accentText);
}

export function saveAndApplyTheme(
  workThemeId: PastelThemeId,
  hobbyThemeId: PastelThemeId = getSavedHobbyThemeId(),
  appMode: 'work' | 'hobby' = getSavedAppMode()
): void {
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, workThemeId);
    window.localStorage.setItem(HOBBY_THEME_STORAGE_KEY, hobbyThemeId);
    window.localStorage.setItem(APP_MODE_STORAGE_KEY, appMode);
  } catch {
    // Ignore storage errors
  }
  applyThemeToDocument(appMode === 'hobby' ? hobbyThemeId : workThemeId);
}

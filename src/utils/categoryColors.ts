import type { CategoryColorKey } from '../types/calendar';

export interface CategoryColorStyle {
  key: CategoryColorKey;
  label: string;
  swatchClass: string;
  blockClass: string;
  hoverBlockClass: string;
  titleClass: string;
  metaClass: string;
  monthChipClass: string;
}

export const CATEGORY_COLORS: Record<CategoryColorKey, CategoryColorStyle> = {
  cobalt: {
    key: 'cobalt',
    label: 'Cobalt',
    swatchClass: 'bg-[#60A5FA]',
    blockClass: 'bg-[#3B82F6]/15 border-[#60A5FA]/40',
    hoverBlockClass: 'hover:bg-[#3B82F6]/22 hover:border-[#60A5FA]/65',
    titleClass: 'text-[#EFF6FF]',
    metaClass: 'text-[#BFDBFE]/80',
    monthChipClass: 'bg-[#3B82F6]/15 border-[#60A5FA]/35 text-[#DBEAFE] hover:bg-[#3B82F6]/25',
  },
  emerald: {
    key: 'emerald',
    label: 'Emerald',
    swatchClass: 'bg-emerald-400',
    blockClass: 'bg-emerald-500/15 border-emerald-400/40',
    hoverBlockClass: 'hover:bg-emerald-500/22 hover:border-emerald-400/65',
    titleClass: 'text-emerald-50',
    metaClass: 'text-emerald-200/80',
    monthChipClass: 'bg-emerald-500/15 border-emerald-400/35 text-emerald-100 hover:bg-emerald-500/25',
  },
  amber: {
    key: 'amber',
    label: 'Amber',
    swatchClass: 'bg-amber-400',
    blockClass: 'bg-amber-500/15 border-amber-400/40',
    hoverBlockClass: 'hover:bg-amber-500/22 hover:border-amber-400/65',
    titleClass: 'text-amber-50',
    metaClass: 'text-amber-200/80',
    monthChipClass: 'bg-amber-500/15 border-amber-400/35 text-amber-100 hover:bg-amber-500/25',
  },
  rose: {
    key: 'rose',
    label: 'Rose',
    swatchClass: 'bg-rose-400',
    blockClass: 'bg-rose-500/15 border-rose-400/40',
    hoverBlockClass: 'hover:bg-rose-500/22 hover:border-rose-400/65',
    titleClass: 'text-rose-50',
    metaClass: 'text-rose-200/80',
    monthChipClass: 'bg-rose-500/15 border-rose-400/35 text-rose-100 hover:bg-rose-500/25',
  },
  violet: {
    key: 'violet',
    label: 'Violet',
    swatchClass: 'bg-violet-400',
    blockClass: 'bg-violet-500/15 border-violet-400/40',
    hoverBlockClass: 'hover:bg-violet-500/22 hover:border-violet-400/65',
    titleClass: 'text-violet-50',
    metaClass: 'text-violet-200/80',
    monthChipClass: 'bg-violet-500/15 border-violet-400/35 text-violet-100 hover:bg-violet-500/25',
  },
  cyan: {
    key: 'cyan',
    label: 'Cyan',
    swatchClass: 'bg-cyan-400',
    blockClass: 'bg-cyan-500/15 border-cyan-400/40',
    hoverBlockClass: 'hover:bg-cyan-500/22 hover:border-cyan-400/65',
    titleClass: 'text-cyan-50',
    metaClass: 'text-cyan-200/80',
    monthChipClass: 'bg-cyan-500/15 border-cyan-400/35 text-cyan-100 hover:bg-cyan-500/25',
  },
};

export const CATEGORY_COLOR_LIST: CategoryColorStyle[] = Object.values(CATEGORY_COLORS);

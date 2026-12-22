import type {
  CalendarCategory,
  CalendarEvent,
  CognitiveScript,
  ExperimentPact,
  FieldNote,
  MusicAlbum,
  MusicLibraryState,
  PlusMinusNextEntry,
  ResistanceCheckIn,
  Sprint,
  TaskItem,
} from '../../shared/types/index.ts';
import { getDayOfWeek } from '../../shared/utils/dateUtils.ts';
import { expandEventsForRange } from '../../shared/utils/recurrence.ts';
import { getTaskModeTag } from '../../shared/utils/taskMode.ts';
import { getMusicRatingColorClass } from '../music/musicRating.ts';

export type RewindKind = 'general' | 'music';
export type RewindYearSelection = number | 'all';

export function isDecemberMonth(date: Date = new Date()): boolean {
  return date.getMonth() === 11;
}

export function getDefaultRewindYear(date: Date = new Date()): number {
  return date.getFullYear();
}

const MONTH_SHORT_LABELS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const MONTH_FULL_LABELS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const WEEKDAY_LABELS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

const EXPONENTIAL_CITY_THRESHOLDS: number[] = (() => {
  const arr = [0];
  let total = 0;
  for (let lvl = 1; lvl < 25; lvl++) {
    const step = Math.max(1, Math.round(1.4 * Math.pow(1.23, lvl - 1)));
    total += step;
    arr.push(total);
  }
  return arr;
})();

function computeDistrictLevel(points: number): number {
  let level = 1;
  for (let i = 1; i < EXPONENTIAL_CITY_THRESHOLDS.length; i++) {
    if (points >= EXPONENTIAL_CITY_THRESHOLDS[i]) {
      level = i + 1;
    } else {
      break;
    }
  }
  return level;
}

function getCityEraName(cityState: number): string {
  if (cityState >= 85) return 'Astral Citadel';
  if (cityState >= 65) return 'Luminescent Metropolis';
  if (cityState >= 45) return 'Clockwork Township';
  if (cityState >= 25) return 'Growing Settlement';
  return 'Frontier Outpost';
}

export function extractYearFromIsoOrDate(value?: string | null): number | null {
  if (!value || typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;

  const isoPrefix = /^(\d{4})-\d{2}-\d{2}/.exec(trimmed);
  if (isoPrefix) {
    const yr = Number(isoPrefix[1]);
    return yr >= 1900 && yr <= 2100 ? yr : null;
  }

  const parsed = Date.parse(trimmed);
  if (!Number.isNaN(parsed)) {
    const yr = new Date(parsed).getFullYear();
    return yr >= 1900 && yr <= 2100 ? yr : null;
  }

  return null;
}

export function extractReleaseYear(rawDate?: string | null): number | null {
  if (!rawDate || typeof rawDate !== 'string') return null;
  const trimmed = rawDate.trim();
  if (!trimmed) return null;

  const dmy = /^\d{1,2}\/\d{1,2}\/(\d{4})$/.exec(trimmed);
  if (dmy) {
    const yr = Number(dmy[1]);
    return yr >= 1000 && yr <= 2100 ? yr : null;
  }

  const my = /^\d{1,2}\/(\d{4})$/.exec(trimmed);
  if (my) {
    const yr = Number(my[1]);
    return yr >= 1000 && yr <= 2100 ? yr : null;
  }

  const iso = /^(\d{4})-\d{2}-\d{2}$/.exec(trimmed);
  if (iso) {
    const yr = Number(iso[1]);
    return yr >= 1000 && yr <= 2100 ? yr : null;
  }

  const yyyy = /^(\d{4})$/.exec(trimmed);
  if (yyyy) {
    const yr = Number(yyyy[1]);
    return yr >= 1000 && yr <= 2100 ? yr : null;
  }

  return null;
}

export function getAvailableRewindYears(params: {
  events: CalendarEvent[];
  tasks: TaskItem[];
  sprints: Sprint[];
  pacts: ExperimentPact[];
  fieldNotes: FieldNote[];
  plusMinusNext: PlusMinusNextEntry[];
  musicLibrary: MusicLibraryState | null;
}): number[] {
  const currentYear = new Date().getFullYear();
  const years = new Set<number>([currentYear]);

  const addIfValid = (val?: string | null) => {
    const yr = extractYearFromIsoOrDate(val);
    if (yr !== null && yr >= 2000 && yr <= currentYear + 1) {
      years.add(yr);
    }
  };

  for (const ev of params.events) {
    addIfValid(ev.date);
    addIfValid(ev.createdAt);
  }
  for (const task of params.tasks) {
    addIfValid(task.dueDate);
    addIfValid(task.updatedAt);
    addIfValid(task.createdAt);
  }
  for (const sp of params.sprints) {
    addIfValid(sp.startDate);
    addIfValid(sp.endDate);
  }
  for (const p of params.pacts) {
    addIfValid(p.startDate);
    for (const c of p.checkIns) {
      addIfValid(c.date);
    }
  }
  for (const fn of params.fieldNotes) {
    addIfValid(fn.date);
  }
  for (const r of params.plusMinusNext) {
    addIfValid(r.date);
  }
  if (params.musicLibrary) {
    for (const alb of params.musicLibrary.albums) {
      addIfValid(alb.updatedAt);
    }
    for (const art of params.musicLibrary.artists) {
      addIfValid(art.updatedAt);
    }
  }

  return Array.from(years).sort((a, b) => b - a);
}

export interface MonthlyCalendarStat {
  monthIndex: number;
  shortLabel: string;
  fullLabel: string;
  events: number;
  hours: number;
}

export interface CategoryBreakdownStat {
  id: string;
  name: string;
  colorKey: string;
  count: number;
  hours: number;
}

export interface GeneralRewindStats {
  year: RewindYearSelection;
  hasAnyData: boolean;
  calendar: {
    totalEvents: number;
    timedEvents: number;
    allDayEvents: number;
    totalTimedHours: number;
    monthly: MonthlyCalendarStat[];
    busiestMonth: MonthlyCalendarStat | null;
    busiestWeekday: { label: string; count: number } | null;
    topCategories: CategoryBreakdownStat[];
  };
  tasks: {
    totalInScope: number;
    completedTotal: number;
    openTotal: number;
    completionRate: number;
    workCompleted: number;
    hobbyCompleted: number;
    workTotal: number;
    hobbyTotal: number;
    estimatedHoursCompleted: number;
    storyPointsCompleted: number;
    priorityCompleted: {
      urgent: number;
      high: number;
      medium: number;
      low: number;
    };
    topCategoryName: string | null;
  };
  sprints: {
    totalSprints: number;
    completedSprints: number;
    activeSprints: number;
    sprintPointsDelivered: number;
    sprintTasksCompleted: number;
    topSprint: { name: string; points: number; tasksCompleted: number } | null;
  };
  experiments: {
    pactsCount: number;
    completedOrPivotedPacts: number;
    doneCheckIns: number;
    skippedDataCheckIns: number;
    totalCheckIns: number;
    fieldNotesCount: number;
    energyBalance: {
      fueled: number;
      neutral: number;
      drained: number;
    };
    reviewsCount: number;
    cityState: number;
    cityEra: string;
  };
  musicSnapshot: {
    available: boolean;
    albumsInYear: number;
    totalVaultAlbums: number;
    ratedCount: number;
    averageRating: number | null;
    starredTracksCount: number;
  };
}

function matchesYearSelection(
  dateStr: string | undefined | null,
  year: RewindYearSelection
): boolean {
  if (year === 'all') return Boolean(dateStr);
  return extractYearFromIsoOrDate(dateStr) === year;
}

export function computeGeneralRewindStats(params: {
  year: RewindYearSelection;
  events: CalendarEvent[];
  categories: CalendarCategory[];
  tasks: TaskItem[];
  sprints: Sprint[];
  pacts: ExperimentPact[];
  fieldNotes: FieldNote[];
  cognitiveScripts: CognitiveScript[];
  resistanceLogs: ResistanceCheckIn[];
  plusMinusNext: PlusMinusNextEntry[];
  musicLibrary: MusicLibraryState | null;
}): GeneralRewindStats {
  const {
    year,
    events,
    categories,
    tasks,
    sprints,
    pacts,
    fieldNotes,
    cognitiveScripts,
    resistanceLogs,
    plusMinusNext,
    musicLibrary,
  } = params;

  const currentYear = new Date().getFullYear();
  let rangeStart = `${year}-01-01`;
  let rangeEnd = `${year}-12-31`;

  if (year === 'all') {
    const eventYears = events
      .map((e) => extractYearFromIsoOrDate(e.date))
      .filter((y): y is number => y !== null);
    const minYear =
      eventYears.length > 0
        ? Math.max(2000, Math.min(...eventYears))
        : currentYear;
    const maxYear =
      eventYears.length > 0
        ? Math.min(currentYear + 1, Math.max(currentYear, ...eventYears))
        : currentYear;
    rangeStart = `${minYear}-01-01`;
    rangeEnd = `${maxYear}-12-31`;
  }

  const expandedEvents =
    events.length > 0 ? expandEventsForRange(events, rangeStart, rangeEnd) : [];

  const monthly: MonthlyCalendarStat[] = MONTH_SHORT_LABELS.map((shortLabel, idx) => ({
    monthIndex: idx,
    shortLabel,
    fullLabel: MONTH_FULL_LABELS[idx],
    events: 0,
    hours: 0,
  }));

  const weekdayCounts = new Array<number>(7).fill(0);
  const categoryMap = new Map(categories.map((c) => [c.id, c]));
  const categoryUsage = new Map<string, { count: number; minutes: number }>();

  let timedEvents = 0;
  let allDayEvents = 0;
  let totalTimedMinutes = 0;

  for (const ev of expandedEvents) {
    const monthPart = Number(ev.occurrenceDate.slice(5, 7)) - 1;
    const durMinutes = ev.isAllDay
      ? 0
      : Math.max(0, ev.endMinutes - ev.startMinutes);

    if (ev.isAllDay) {
      allDayEvents += 1;
    } else {
      timedEvents += 1;
      totalTimedMinutes += durMinutes;
    }

    if (monthPart >= 0 && monthPart < 12) {
      monthly[monthPart].events += 1;
      monthly[monthPart].hours += durMinutes / 60;
    }

    const dow = getDayOfWeek(ev.occurrenceDate);
    if (dow >= 0 && dow < 7) {
      weekdayCounts[dow] += 1;
    }

    const prevCat = categoryUsage.get(ev.categoryId) ?? { count: 0, minutes: 0 };
    prevCat.count += 1;
    prevCat.minutes += durMinutes;
    categoryUsage.set(ev.categoryId, prevCat);
  }

  for (const m of monthly) {
    m.hours = Math.round(m.hours * 10) / 10;
  }

  const busiestMonth =
    expandedEvents.length > 0
      ? monthly.reduce((best, cur) => {
          if (cur.events !== best.events) {
            return cur.events > best.events ? cur : best;
          }
          return cur.hours > best.hours ? cur : best;
        }, monthly[0])
      : null;

  let bestDowIdx = -1;
  let bestDowCount = 0;
  weekdayCounts.forEach((cnt, idx) => {
    if (cnt > bestDowCount) {
      bestDowCount = cnt;
      bestDowIdx = idx;
    }
  });

  const topCategories: CategoryBreakdownStat[] = Array.from(categoryUsage.entries())
    .map(([id, usage]) => {
      const cat = categoryMap.get(id);
      return {
        id,
        name: cat?.name ?? 'Uncategorized',
        colorKey: cat?.colorKey ?? 'cobalt',
        count: usage.count,
        hours: Math.round((usage.minutes / 60) * 10) / 10,
      };
    })
    .sort((a, b) => b.count - a.count || b.hours - a.hours)
    .slice(0, 4);

  // Tasks (Work + Hobby combined, plus explicit Work vs Hobby breakdown)
  const tasksInScope =
    year === 'all'
      ? tasks
      : tasks.filter(
          (t) =>
            matchesYearSelection(t.dueDate, year) ||
            matchesYearSelection(t.updatedAt, year) ||
            matchesYearSelection(t.createdAt, year)
        );

  const completedTasks = tasksInScope.filter((t) =>
    year === 'all'
      ? t.completed
      : t.completed &&
        matchesYearSelection(t.updatedAt || t.dueDate || t.createdAt, year)
  );

  const workTotal = tasksInScope.filter((t) => getTaskModeTag(t) === 'work').length;
  const hobbyTotal = tasksInScope.filter((t) => getTaskModeTag(t) === 'hobby').length;
  const workCompleted = completedTasks.filter((t) => getTaskModeTag(t) === 'work').length;
  const hobbyCompleted = completedTasks.filter((t) => getTaskModeTag(t) === 'hobby').length;

  let estimatedMinutesCompleted = 0;
  let storyPointsCompleted = 0;
  const priorityCompleted = { urgent: 0, high: 0, medium: 0, low: 0 };
  const taskCatCounts = new Map<string, number>();

  for (const t of completedTasks) {
    estimatedMinutesCompleted += t.estimatedMinutes ?? 0;
    storyPointsCompleted += t.storyPoints ?? 0;
    priorityCompleted[t.priority] += 1;
    taskCatCounts.set(t.categoryId, (taskCatCounts.get(t.categoryId) ?? 0) + 1);
  }

  let topTaskCategoryName: string | null = null;
  let topTaskCategoryCount = 0;
  for (const [catId, count] of taskCatCounts.entries()) {
    if (count > topTaskCategoryCount) {
      topTaskCategoryCount = count;
      topTaskCategoryName = categoryMap.get(catId)?.name ?? null;
    }
  }

  // Sprints
  const sprintsInScope =
    year === 'all'
      ? sprints
      : sprints.filter(
          (s) =>
            matchesYearSelection(s.startDate, year) ||
            matchesYearSelection(s.endDate, year)
        );

  const completedSprints = sprintsInScope.filter((s) => s.status === 'completed').length;
  const activeSprints = sprintsInScope.filter((s) => s.status === 'active').length;

  let sprintPointsDelivered = 0;
  let sprintTasksCompleted = 0;
  let topSprint: { name: string; points: number; tasksCompleted: number } | null = null;

  for (const sp of sprintsInScope) {
    const doneForSprint = tasks.filter((t) => t.sprintId === sp.id && t.completed);
    const pts = doneForSprint.reduce((sum, t) => sum + (t.storyPoints ?? 0), 0);
    sprintPointsDelivered += pts;
    sprintTasksCompleted += doneForSprint.length;
    if (
      !topSprint ||
      pts > topSprint.points ||
      (pts === topSprint.points && doneForSprint.length > topSprint.tasksCompleted)
    ) {
      topSprint = {
        name: sp.name,
        points: pts,
        tasksCompleted: doneForSprint.length,
      };
    }
  }

  // Tiny Experiments
  const checkInsInScope = pacts.flatMap((p) =>
    p.checkIns.filter((c) => matchesYearSelection(c.date, year))
  );
  const doneCheckIns = checkInsInScope.filter((c) => c.status === 'done').length;
  const skippedDataCheckIns = checkInsInScope.filter(
    (c) => c.status === 'skipped-data'
  ).length;
  const pactsInScope =
    year === 'all'
      ? pacts
      : pacts.filter(
          (p) =>
            matchesYearSelection(p.startDate, year) ||
            p.checkIns.some((c) => matchesYearSelection(c.date, year))
        );
  const completedOrPivotedPacts = pactsInScope.filter(
    (p) => p.status === 'completed' || p.status === 'pivoted'
  ).length;

  const fieldNotesInScope = fieldNotes.filter((fn) =>
    matchesYearSelection(fn.date, year)
  );
  const energyBalance = {
    fueled: fieldNotesInScope.filter((n) => n.energyImpact === 'fueled').length,
    neutral: fieldNotesInScope.filter((n) => n.energyImpact === 'neutral').length,
    drained: fieldNotesInScope.filter((n) => n.energyImpact === 'drained').length,
  };
  const reviewsInScope = plusMinusNext.filter((r) =>
    matchesYearSelection(r.date, year)
  );

  // Tiny City State (mirrors TinyCityDiorama progression across all logs)
  const observatoryPoints =
    fieldNotes.length +
    cognitiveScripts.reduce((acc, s) => acc + (s.unlearned ? 2 : 1), 0);
  const allTotalCheckIns = pacts.reduce((acc, p) => acc + p.checkIns.length, 0);
  const allCompletedOrPivoted = pacts.filter(
    (p) => p.status === 'completed' || p.status === 'pivoted'
  ).length;
  const workshopPoints = allTotalCheckIns + allCompletedOrPivoted * 2 + pacts.length;
  const conservatoryPoints =
    resistanceLogs.length * 2 +
    pacts.filter((p) => p.kairosMode === 'gentle' || p.kairosMode === 'deep').length;
  const publicShares = plusMinusNext.filter((r) =>
    Boolean(r.learnInPublicSummary)
  ).length;
  const agoraPoints = plusMinusNext.length * 2 + publicShares * 2;

  const cityState =
    computeDistrictLevel(observatoryPoints) +
    computeDistrictLevel(workshopPoints) +
    computeDistrictLevel(conservatoryPoints) +
    computeDistrictLevel(agoraPoints);

  // Quick Music snapshot
  const musicAlbumsAll = musicLibrary?.albums ?? [];
  const musicAlbumsInYear =
    year === 'all'
      ? musicAlbumsAll
      : musicAlbumsAll.filter((a) => matchesYearSelection(a.updatedAt, year));
  const musicRated = musicAlbumsInYear.filter((a) => a.rating !== undefined);
  const musicAvg =
    musicRated.length > 0
      ? Math.round(
          (musicRated.reduce((s, a) => s + (a.rating ?? 0), 0) / musicRated.length) *
            100
        ) / 100
      : null;
  const musicStarred = musicAlbumsInYear.reduce(
    (s, a) => s + a.likedSongs.filter((song) => song.starred).length,
    0
  );

  const hasAnyData =
    expandedEvents.length > 0 ||
    tasksInScope.length > 0 ||
    sprintsInScope.length > 0 ||
    pactsInScope.length > 0 ||
    fieldNotesInScope.length > 0 ||
    reviewsInScope.length > 0 ||
    musicAlbumsInYear.length > 0;

  return {
    year,
    hasAnyData,
    calendar: {
      totalEvents: expandedEvents.length,
      timedEvents,
      allDayEvents,
      totalTimedHours: Math.round((totalTimedMinutes / 60) * 10) / 10,
      monthly,
      busiestMonth,
      busiestWeekday:
        bestDowIdx >= 0 && bestDowCount > 0
          ? { label: WEEKDAY_LABELS[bestDowIdx], count: bestDowCount }
          : null,
      topCategories,
    },
    tasks: {
      totalInScope: tasksInScope.length,
      completedTotal: completedTasks.length,
      openTotal: Math.max(0, tasksInScope.length - completedTasks.length),
      completionRate:
        tasksInScope.length > 0
          ? Math.round((completedTasks.length / tasksInScope.length) * 100)
          : 0,
      workCompleted,
      hobbyCompleted,
      workTotal,
      hobbyTotal,
      estimatedHoursCompleted:
        Math.round((estimatedMinutesCompleted / 60) * 10) / 10,
      storyPointsCompleted,
      priorityCompleted,
      topCategoryName: topTaskCategoryName,
    },
    sprints: {
      totalSprints: sprintsInScope.length,
      completedSprints,
      activeSprints,
      sprintPointsDelivered,
      sprintTasksCompleted,
      topSprint,
    },
    experiments: {
      pactsCount: pactsInScope.length,
      completedOrPivotedPacts,
      doneCheckIns,
      skippedDataCheckIns,
      totalCheckIns: checkInsInScope.length,
      fieldNotesCount: fieldNotesInScope.length,
      energyBalance,
      reviewsCount: reviewsInScope.length,
      cityState,
      cityEra: getCityEraName(cityState),
    },
    musicSnapshot: {
      available: Boolean(musicLibrary?.exists && musicAlbumsAll.length > 0),
      albumsInYear: musicAlbumsInYear.length,
      totalVaultAlbums: musicAlbumsAll.length,
      ratedCount: musicRated.length,
      averageRating: musicAvg,
      starredTracksCount: musicStarred,
    },
  };
}

export interface MusicRatingTierStat {
  id: 'green' | 'blue' | 'orange' | 'red';
  label: string;
  rangeLabel: string;
  colorClass: string;
  barClass: string;
  count: number;
  percentage: number;
}

export interface MusicReleaseDecadeStat {
  decade: number;
  label: string;
  count: number;
}

export interface MusicArtistStat {
  name: string;
  albumsCount: number;
  ratedCount: number;
  averageRating: number | null;
  starredCount: number;
}

export interface MusicStarredTrackHighlight {
  trackTitle: string;
  albumTitle: string;
  artistName: string;
  albumRating?: number;
}

export interface MusicRewindStats {
  year: RewindYearSelection;
  vaultExists: boolean;
  totalVaultAlbums: number;
  untimestampedAlbumsCount: number;
  hasAnyData: boolean;
  overview: {
    albumsLoggedCount: number;
    ratedCount: number;
    unratedCount: number;
    averageRating: number | null;
    artistsInYearCount: number;
    listenedArtistsTotal: number;
    toListenArtistsTotal: number;
    likedTracksCount: number;
    starredTracksCount: number;
    coversCount: number;
  };
  topAlbums: {
    id: string;
    title: string;
    artistName: string;
    rating?: number;
    ratingColorClass: string;
    releaseDate: string;
    coverUrl?: string;
    starredCount: number;
    likedCount: number;
  }[];
  ratingTiers: MusicRatingTierStat[];
  releaseInsights: {
    datedCount: number;
    topDecade: MusicReleaseDecadeStat | null;
    decades: MusicReleaseDecadeStat[];
    oldestRelease: {
      title: string;
      artistName: string;
      year: number;
      date: string;
    } | null;
    newestRelease: {
      title: string;
      artistName: string;
      year: number;
      date: string;
    } | null;
    averageReleaseYear: number | null;
  };
  topArtists: MusicArtistStat[];
  starredHighlights: MusicStarredTrackHighlight[];
}

export function computeMusicRewindStats(params: {
  year: RewindYearSelection;
  musicLibrary: MusicLibraryState | null;
}): MusicRewindStats {
  const { year, musicLibrary } = params;
  const allAlbums = musicLibrary?.albums ?? [];
  const allArtists = musicLibrary?.artists ?? [];
  const untimestampedAlbumsCount = allAlbums.filter((a) => !a.updatedAt).length;

  const albumsInScope: MusicAlbum[] =
    year === 'all'
      ? allAlbums
      : allAlbums.filter((a) => matchesYearSelection(a.updatedAt, year));

  const ratedAlbums = albumsInScope.filter((a) => a.rating !== undefined);
  const averageRating =
    ratedAlbums.length > 0
      ? Math.round(
          (ratedAlbums.reduce((s, a) => s + (a.rating ?? 0), 0) /
            ratedAlbums.length) *
            100
        ) / 100
      : null;

  const likedTracksCount = albumsInScope.reduce(
    (s, a) => s + a.likedSongs.length,
    0
  );
  const starredTracksCount = albumsInScope.reduce(
    (s, a) => s + a.likedSongs.filter((song) => song.starred).length,
    0
  );
  const coversCount = albumsInScope.filter((a) => Boolean(a.coverUrl)).length;

  // Rating tier distribution aligned strictly to Music rating color rules
  let greenCount = 0;
  let blueCount = 0;
  let orangeCount = 0;
  let redCount = 0;

  for (const alb of ratedAlbums) {
    const r = alb.rating!;
    if (r <= 2.5) redCount += 1;
    else if (r <= 5) orangeCount += 1;
    else if (r <= 7.5) blueCount += 1;
    else greenCount += 1;
  }

  const tierDenom = Math.max(1, ratedAlbums.length);
  const ratingTiers: MusicRatingTierStat[] = [
    {
      id: 'green',
      label: 'Standout Favorites',
      rangeLabel: '7.6 – 10',
      colorClass: 'text-green-400',
      barClass: 'bg-green-400',
      count: greenCount,
      percentage: Math.round((greenCount / tierDenom) * 100),
    },
    {
      id: 'blue',
      label: 'Solid Listens',
      rangeLabel: '5.1 – 7.5',
      colorClass: 'text-sky-400',
      barClass: 'bg-sky-400',
      count: blueCount,
      percentage: Math.round((blueCount / tierDenom) * 100),
    },
    {
      id: 'orange',
      label: 'Mixed Impressions',
      rangeLabel: '2.6 – 5',
      colorClass: 'text-orange-400',
      barClass: 'bg-orange-400',
      count: orangeCount,
      percentage: Math.round((orangeCount / tierDenom) * 100),
    },
    {
      id: 'red',
      label: 'Rare Misses',
      rangeLabel: '0 – 2.5',
      colorClass: 'text-red-400',
      barClass: 'bg-red-400',
      count: redCount,
      percentage: Math.round((redCount / tierDenom) * 100),
    },
  ];

  const topAlbums = [...albumsInScope]
    .sort((a, b) => {
      const dr = (b.rating ?? -1) - (a.rating ?? -1);
      if (dr !== 0) return dr;
      const ds =
        b.likedSongs.filter((s) => s.starred).length -
        a.likedSongs.filter((s) => s.starred).length;
      if (ds !== 0) return ds;
      return b.likedSongs.length - a.likedSongs.length;
    })
    .slice(0, 6)
    .map((a) => ({
      id: a.id,
      title: a.title,
      artistName: a.artistName || 'Unknown Artist',
      rating: a.rating,
      ratingColorClass:
        a.rating !== undefined ? getMusicRatingColorClass(a.rating) : 'text-slate-400',
      releaseDate: a.date,
      coverUrl: a.coverUrl,
      starredCount: a.likedSongs.filter((s) => s.starred).length,
      likedCount: a.likedSongs.length,
    }));

  // Release-year insights from album.date
  const decadeCounts = new Map<number, number>();
  let releaseYearSum = 0;
  let releaseDatedCount = 0;
  let oldestRelease: MusicRewindStats['releaseInsights']['oldestRelease'] = null;
  let newestRelease: MusicRewindStats['releaseInsights']['newestRelease'] = null;

  for (const alb of albumsInScope) {
    const ry = extractReleaseYear(alb.date);
    if (ry === null) continue;
    releaseDatedCount += 1;
    releaseYearSum += ry;

    const decade = Math.floor(ry / 10) * 10;
    decadeCounts.set(decade, (decadeCounts.get(decade) ?? 0) + 1);

    if (!oldestRelease || ry < oldestRelease.year) {
      oldestRelease = {
        title: alb.title,
        artistName: alb.artistName || 'Unknown Artist',
        year: ry,
        date: alb.date,
      };
    }
    if (!newestRelease || ry > newestRelease.year) {
      newestRelease = {
        title: alb.title,
        artistName: alb.artistName || 'Unknown Artist',
        year: ry,
        date: alb.date,
      };
    }
  }

  const decades: MusicReleaseDecadeStat[] = Array.from(decadeCounts.entries())
    .map(([decade, count]) => ({
      decade,
      label: `${decade}s`,
      count,
    }))
    .sort((a, b) => b.count - a.count || b.decade - a.decade)
    .slice(0, 6);

  // Artist leaderboard within the selected year
  const artistAgg = new Map<
    string,
    {
      displayName: string;
      albumsCount: number;
      ratingSum: number;
      ratedCount: number;
      starredCount: number;
    }
  >();

  for (const alb of albumsInScope) {
    const rawName = alb.artistName?.trim();
    if (!rawName) continue;
    const key = rawName.toLowerCase();
    const cur = artistAgg.get(key) ?? {
      displayName: rawName,
      albumsCount: 0,
      ratingSum: 0,
      ratedCount: 0,
      starredCount: 0,
    };
    cur.albumsCount += 1;
    if (alb.rating !== undefined) {
      cur.ratingSum += alb.rating;
      cur.ratedCount += 1;
    }
    cur.starredCount += alb.likedSongs.filter((s) => s.starred).length;
    artistAgg.set(key, cur);
  }

  const topArtists: MusicArtistStat[] = Array.from(artistAgg.values())
    .map((a) => ({
      name: a.displayName,
      albumsCount: a.albumsCount,
      ratedCount: a.ratedCount,
      averageRating:
        a.ratedCount > 0
          ? Math.round((a.ratingSum / a.ratedCount) * 100) / 100
          : null,
      starredCount: a.starredCount,
    }))
    .sort((a, b) => {
      if (b.albumsCount !== a.albumsCount) return b.albumsCount - a.albumsCount;
      return (b.averageRating ?? -1) - (a.averageRating ?? -1);
    })
    .slice(0, 6);

  const starredHighlights: MusicStarredTrackHighlight[] = [];
  for (const alb of topAlbums.length > 0 ? albumsInScope : []) {
    for (const song of alb.likedSongs) {
      if (song.starred) {
        starredHighlights.push({
          trackTitle: song.title,
          albumTitle: alb.title,
          artistName: alb.artistName || 'Unknown Artist',
          albumRating: alb.rating,
        });
      }
    }
  }
  starredHighlights.sort(
    (a, b) => (b.albumRating ?? -1) - (a.albumRating ?? -1)
  );

  const listenedArtistsTotal = allArtists.filter(
    (a) => a.status === 'listened' || a.status === 'unlisted'
  ).length;
  const toListenArtistsTotal = allArtists.filter(
    (a) => a.status === 'to-listen'
  ).length;

  return {
    year,
    vaultExists: Boolean(musicLibrary?.exists),
    totalVaultAlbums: allAlbums.length,
    untimestampedAlbumsCount,
    hasAnyData: albumsInScope.length > 0,
    overview: {
      albumsLoggedCount: albumsInScope.length,
      ratedCount: ratedAlbums.length,
      unratedCount: Math.max(0, albumsInScope.length - ratedAlbums.length),
      averageRating,
      artistsInYearCount: artistAgg.size,
      listenedArtistsTotal,
      toListenArtistsTotal,
      likedTracksCount,
      starredTracksCount,
      coversCount,
    },
    topAlbums,
    ratingTiers,
    releaseInsights: {
      datedCount: releaseDatedCount,
      topDecade: decades[0] ?? null,
      decades,
      oldestRelease,
      newestRelease,
      averageReleaseYear:
        releaseDatedCount > 0
          ? Math.round(releaseYearSum / releaseDatedCount)
          : null,
    },
    topArtists,
    starredHighlights: starredHighlights.slice(0, 8),
  };
}

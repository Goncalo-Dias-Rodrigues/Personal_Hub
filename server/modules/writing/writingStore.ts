import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import sanitizeHtml from 'sanitize-html';
import type {
  StoryBibleCard,
  WritingCardCategory,
  WritingChapter,
  WritingFontFamily,
  WritingProject,
  WritingScene,
  WritingSceneStatus,
  WritingSnapshot,
  WritingStore,
} from '../../../src/shared/types/index.ts';
import {
  assertInsideVaultDir,
  sanitizeVaultPath,
  toSafeMarkdownBaseName,
} from '../../shared/storage/pathSecurity.ts';

const VALID_SCENE_STATUSES: ReadonlySet<WritingSceneStatus> = new Set([
  'outline',
  'draft',
  'revising',
  'final',
]);

const VALID_CARD_CATEGORIES: ReadonlySet<WritingCardCategory> = new Set([
  'character',
  'setting',
  'worldbuilding',
  'plot',
]);

const VALID_FONTS: ReadonlySet<WritingFontFamily> = new Set([
  'serif',
  'sans',
  'mono',
]);

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function cleanText(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function cleanLongText(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.replace(/\r\n/g, '\n').slice(0, maxLen);
}

function getTodayDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function sanitizeWritingHtml(raw: unknown): string {
  if (typeof raw !== 'string') return '<p></p>';
  const cleaned = sanitizeHtml(raw.slice(0, 1_500_000), {
    allowedTags: [
      'p',
      'br',
      'h1',
      'h2',
      'h3',
      'h4',
      'strong',
      'b',
      'em',
      'i',
      'u',
      's',
      'del',
      'mark',
      'blockquote',
      'ul',
      'ol',
      'li',
      'hr',
      'span',
    ],
    allowedAttributes: {
      p: ['style'],
      h1: ['style'],
      h2: ['style'],
      h3: ['style'],
      h4: ['style'],
      blockquote: ['style'],
      mark: ['data-color', 'style'],
      span: ['style'],
    },
    allowedStyles: {
      '*': {
        'text-align': [/^(left|center|right|justify)$/i],
        'background-color': [/^#[0-9a-f]{3,8}$/i, /^rgba?\([^)]+\)$/i],
        color: [/^#[0-9a-f]{3,8}$/i, /^rgba?\([^)]+\)$/i],
      },
    },
    disallowedTagsMode: 'discard',
  }).trim();

  return cleaned || '<p></p>';
}

export function htmlToPlainText(html: string): string {
  if (!html) return '';
  const withBreaks = html
    .replace(/<hr\s*\/?>/gi, '\n\n* * *\n\n')
    .replace(/<\/(p|h1|h2|h3|h4|blockquote|li)>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n');

  const stripped = withBreaks
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");

  return stripped.replace(/\n{3,}/g, '\n\n').trim();
}

export function countWordsAndCharsFromHtml(html: string): {
  wordCount: number;
  characterCount: number;
} {
  const text = htmlToPlainText(html);
  if (!text) return { wordCount: 0, characterCount: 0 };
  const words = text.split(/\s+/).filter(Boolean);
  return {
    wordCount: words.length,
    characterCount: text.length,
  };
}

export function htmlToMarkdown(html: string): string {
  if (!html) return '';
  let md = html;
  md = md.replace(/<hr\s*\/?>/gi, '\n\n---\n\n');
  md = md.replace(/<h1[^>]*>([\s\S]*?)<\/h1>/gi, (_, inner) => `\n# ${stripInlineTags(inner)}\n\n`);
  md = md.replace(/<h2[^>]*>([\s\S]*?)<\/h2>/gi, (_, inner) => `\n## ${stripInlineTags(inner)}\n\n`);
  md = md.replace(/<h3[^>]*>([\s\S]*?)<\/h3>/gi, (_, inner) => `\n### ${stripInlineTags(inner)}\n\n`);
  md = md.replace(/<h4[^>]*>([\s\S]*?)<\/h4>/gi, (_, inner) => `\n#### ${stripInlineTags(inner)}\n\n`);
  md = md.replace(/<blockquote[^>]*>([\s\S]*?)<\/blockquote>/gi, (_, inner) => {
    const text = convertInlineFormatting(inner).replace(/<\/?p[^>]*>/gi, '\n').trim();
    return (
      '\n' +
      text
        .split('\n')
        .map((line) => `> ${line.trim()}`)
        .join('\n') +
      '\n\n'
    );
  });
  md = md.replace(/<ul[^>]*>([\s\S]*?)<\/ul>/gi, (_, inner) => {
    const items = [...inner.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/gi)];
    return (
      '\n' +
      items.map((m) => `- ${convertInlineFormatting(m[1]).replace(/<\/?p[^>]*>/gi, '').trim()}`).join('\n') +
      '\n\n'
    );
  });
  md = md.replace(/<ol[^>]*>([\s\S]*?)<\/ol>/gi, (_, inner) => {
    const items = [...inner.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/gi)];
    return (
      '\n' +
      items
        .map(
          (m, idx) =>
            `${idx + 1}. ${convertInlineFormatting(m[1]).replace(/<\/?p[^>]*>/gi, '').trim()}`
        )
        .join('\n') +
      '\n\n'
    );
  });
  md = md.replace(/<p[^>]*>([\s\S]*?)<\/p>/gi, (_, inner) => {
    const line = convertInlineFormatting(inner).trim();
    return line ? `${line}\n\n` : '\n';
  });

  md = convertInlineFormatting(md)
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");

  return md.replace(/\n{3,}/g, '\n\n').trim();
}

function stripInlineTags(str: string): string {
  return str
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .trim();
}

function convertInlineFormatting(str: string): string {
  return str
    .replace(/<br\s*\/?>/gi, '  \n')
    .replace(/<(strong|b)[^>]*>([\s\S]*?)<\/\1>/gi, '**$2**')
    .replace(/<(em|i)[^>]*>([\s\S]*?)<\/\1>/gi, '*$2*')
    .replace(/<(s|del)[^>]*>([\s\S]*?)<\/\1>/gi, '~~$2~~')
    .replace(/<u[^>]*>([\s\S]*?)<\/u>/gi, '<u>$1</u>')
    .replace(/<mark[^>]*>([\s\S]*?)<\/mark>/gi, '==$1==');
}

function escapeHtmlText(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildWordCompatibleHtmlDocument(input: {
  title: string;
  subtitle?: string;
  sections: Array<{ chapterTitle?: string; sceneTitle?: string; contentHtml: string }>;
}): string {
  const bodySections = input.sections
    .map((sec) => {
      const parts: string[] = [];
      if (sec.chapterTitle) {
        parts.push(`<h1 class="chapter-title">${escapeHtmlText(sec.chapterTitle)}</h1>`);
      }
      if (sec.sceneTitle) {
        parts.push(`<h2 class="scene-title">${escapeHtmlText(sec.sceneTitle)}</h2>`);
      }
      parts.push(sanitizeWritingHtml(sec.contentHtml));
      return `<section class="scene-block">${parts.join('\n')}</section>`;
    })
    .join('\n<hr class="scene-divider" />\n');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtmlText(input.title)}</title>
  <style>
    body {
      font-family: Georgia, 'Times New Roman', serif;
      max-width: 740px;
      margin: 48px auto;
      padding: 0 24px;
      line-height: 1.75;
      color: #18181b;
      background: #ffffff;
      font-size: 16px;
    }
    h1.doc-title { font-size: 2.1em; margin-bottom: 0.25em; line-height: 1.2; }
    p.doc-subtitle { color: #52525b; font-style: italic; margin-top: 0; margin-bottom: 2.2em; }
    h1.chapter-title { font-size: 1.6em; margin-top: 2em; margin-bottom: 0.5em; page-break-before: always; }
    h2.scene-title { font-size: 1.2em; color: #3f3f46; margin-top: 1.4em; margin-bottom: 0.6em; }
    blockquote { border-left: 3px solid #d4d4d8; padding-left: 1em; color: #3f3f46; font-style: italic; margin: 1.2em 0; }
    hr, hr.scene-divider { border: none; border-top: 1px solid #e4e4e7; margin: 2em auto; width: 40%; }
    mark { background-color: #fef08a; padding: 0 2px; }
  </style>
</head>
<body>
  <h1 class="doc-title">${escapeHtmlText(input.title)}</h1>
  ${input.subtitle ? `<p class="doc-subtitle">${escapeHtmlText(input.subtitle)}</p>` : ''}
  ${bodySections}
</body>
</html>`;
}

export function createEmptyWritingStore(): WritingStore {
  return {
    version: 1,
    projects: [],
    chapters: [],
    scenes: [],
    cards: [],
    snapshots: [],
    dailyWordLogs: {},
    updatedAt: new Date().toISOString(),
  };
}

export function sanitizeWritingStore(raw: unknown): WritingStore {
  if (!raw || typeof raw !== 'object') {
    return createEmptyWritingStore();
  }
  const obj = raw as Record<string, unknown>;
  const now = new Date().toISOString();

  const projects: WritingProject[] = Array.isArray(obj.projects)
    ? obj.projects
        .filter((p): p is Record<string, unknown> => Boolean(p && typeof p === 'object'))
        .map((p) => {
          const title = cleanText(p.title, 160) || 'Untitled Story';
          const rawTarget = Number(p.targetWordCount);
          const rawDaily = Number(p.dailyWordGoal);
          const rawFontSize = Number(p.preferredFontSize);
          const exportFolderPath = cleanText(p.exportFolderPath, 400) || undefined;
          return {
            id: cleanText(p.id, 80) || crypto.randomUUID(),
            title,
            genre: cleanText(p.genre, 80),
            logline: cleanLongText(p.logline, 1200).trim(),
            targetWordCount:
              Number.isFinite(rawTarget) && rawTarget >= 0
                ? Math.min(2_000_000, Math.round(rawTarget))
                : 50000,
            dailyWordGoal:
              Number.isFinite(rawDaily) && rawDaily >= 0
                ? Math.min(100_000, Math.round(rawDaily))
                : 500,
            ...(exportFolderPath ? { exportFolderPath } : {}),
            ...(cleanText(p.activeSceneId, 80)
              ? { activeSceneId: cleanText(p.activeSceneId, 80) }
              : {}),
            preferredFont:
              typeof p.preferredFont === 'string' &&
              VALID_FONTS.has(p.preferredFont as WritingFontFamily)
                ? (p.preferredFont as WritingFontFamily)
                : 'serif',
            preferredFontSize:
              Number.isFinite(rawFontSize) && rawFontSize >= 13 && rawFontSize <= 24
                ? Math.round(rawFontSize)
                : 17,
            createdAt: typeof p.createdAt === 'string' && p.createdAt ? p.createdAt : now,
            updatedAt: typeof p.updatedAt === 'string' && p.updatedAt ? p.updatedAt : now,
          };
        })
    : [];

  const projectIds = new Set(projects.map((p) => p.id));

  const chapters: WritingChapter[] = Array.isArray(obj.chapters)
    ? obj.chapters
        .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === 'object'))
        .filter((c) => typeof c.projectId === 'string' && projectIds.has(c.projectId))
        .map((c, idx) => ({
          id: cleanText(c.id, 80) || crypto.randomUUID(),
          projectId: String(c.projectId),
          title: cleanText(c.title, 160) || `Chapter ${idx + 1}`,
          order: Number.isFinite(Number(c.order)) ? Number(c.order) : idx,
          summary: cleanLongText(c.summary, 4000),
          collapsed: Boolean(c.collapsed),
          createdAt: typeof c.createdAt === 'string' && c.createdAt ? c.createdAt : now,
          updatedAt: typeof c.updatedAt === 'string' && c.updatedAt ? c.updatedAt : now,
        }))
    : [];

  const chapterIds = new Set(chapters.map((c) => c.id));

  const cards: StoryBibleCard[] = Array.isArray(obj.cards)
    ? obj.cards
        .filter((card): card is Record<string, unknown> => Boolean(card && typeof card === 'object'))
        .filter((card) => typeof card.projectId === 'string' && projectIds.has(card.projectId))
        .map((card) => ({
          id: cleanText(card.id, 80) || crypto.randomUUID(),
          projectId: String(card.projectId),
          category:
            typeof card.category === 'string' &&
            VALID_CARD_CATEGORIES.has(card.category as WritingCardCategory)
              ? (card.category as WritingCardCategory)
              : 'character',
          name: cleanText(card.name, 140) || 'Unnamed Entry',
          roleOrTagline: cleanText(card.roleOrTagline, 180),
          summary: cleanLongText(card.summary, 2000),
          details: cleanLongText(card.details, 16000),
          tags: Array.isArray(card.tags)
            ? card.tags
                .map((t) => cleanText(t, 40))
                .filter(Boolean)
                .slice(0, 12)
            : [],
          createdAt:
            typeof card.createdAt === 'string' && card.createdAt ? card.createdAt : now,
          updatedAt:
            typeof card.updatedAt === 'string' && card.updatedAt ? card.updatedAt : now,
        }))
    : [];

  const cardIds = new Set(cards.map((c) => c.id));

  const scenes: WritingScene[] = Array.isArray(obj.scenes)
    ? obj.scenes
        .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
        .filter(
          (s) =>
            typeof s.projectId === 'string' &&
            projectIds.has(s.projectId) &&
            typeof s.chapterId === 'string' &&
            chapterIds.has(s.chapterId)
        )
        .map((s, idx) => {
          const contentHtml = sanitizeWritingHtml(s.contentHtml);
          const counts = countWordsAndCharsFromHtml(contentHtml);
          return {
            id: cleanText(s.id, 80) || crypto.randomUUID(),
            projectId: String(s.projectId),
            chapterId: String(s.chapterId),
            title: cleanText(s.title, 160) || `Scene ${idx + 1}`,
            order: Number.isFinite(Number(s.order)) ? Number(s.order) : idx,
            status:
              typeof s.status === 'string' &&
              VALID_SCENE_STATUSES.has(s.status as WritingSceneStatus)
                ? (s.status as WritingSceneStatus)
                : 'draft',
            contentHtml,
            wordCount: counts.wordCount,
            characterCount: counts.characterCount,
            outlineNotes: cleanLongText(s.outlineNotes, 20000),
            storyNotes: cleanLongText(s.storyNotes, 20000),
            linkedCardIds: Array.isArray(s.linkedCardIds)
              ? s.linkedCardIds
                  .filter((id): id is string => typeof id === 'string' && cardIds.has(id))
                  .slice(0, 50)
              : [],
            createdAt: typeof s.createdAt === 'string' && s.createdAt ? s.createdAt : now,
            updatedAt: typeof s.updatedAt === 'string' && s.updatedAt ? s.updatedAt : now,
          };
        })
    : [];

  const snapshots: WritingSnapshot[] = Array.isArray(obj.snapshots)
    ? obj.snapshots
        .filter((sn): sn is Record<string, unknown> => Boolean(sn && typeof sn === 'object'))
        .filter((sn) => typeof sn.projectId === 'string' && projectIds.has(sn.projectId))
        .slice(0, 500)
        .map((sn) => {
          const contentHtml = sanitizeWritingHtml(sn.contentHtml);
          const counts = countWordsAndCharsFromHtml(contentHtml);
          return {
            id: cleanText(sn.id, 80) || crypto.randomUUID(),
            projectId: String(sn.projectId),
            sceneId: cleanText(sn.sceneId, 80),
            sceneTitle: cleanText(sn.sceneTitle, 160) || 'Untitled Scene',
            label: cleanText(sn.label, 140) || 'Revision Snapshot',
            contentHtml,
            wordCount: counts.wordCount,
            createdAt:
              typeof sn.createdAt === 'string' && sn.createdAt ? sn.createdAt : now,
          };
        })
    : [];

  const dailyWordLogs: Record<string, number> = {};
  if (obj.dailyWordLogs && typeof obj.dailyWordLogs === 'object' && !Array.isArray(obj.dailyWordLogs)) {
    for (const [dateKey, val] of Object.entries(obj.dailyWordLogs as Record<string, unknown>)) {
      if (!DATE_RE.test(dateKey)) continue;
      const num = Number(val);
      if (Number.isFinite(num) && num >= 0) {
        dailyWordLogs[dateKey] = Math.min(500_000, Math.round(num));
      }
    }
  }

  const activeProjectId =
    typeof obj.activeProjectId === 'string' && projectIds.has(obj.activeProjectId)
      ? obj.activeProjectId
      : projects[0]?.id;

  return {
    version: 1,
    projects,
    chapters,
    scenes,
    cards,
    snapshots,
    dailyWordLogs,
    ...(activeProjectId ? { activeProjectId } : {}),
    updatedAt: typeof obj.updatedAt === 'string' && obj.updatedAt ? obj.updatedAt : now,
  };
}

function assertInsideDir(baseDir: string, targetPath: string): string {
  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(targetPath);
  if (
    resolvedTarget !== resolvedBase &&
    !resolvedTarget.startsWith(resolvedBase + path.sep)
  ) {
    throw new Error('Storage path escapes configured data directory');
  }
  return resolvedTarget;
}

export class LocalWritingStore {
  private readonly dataDir: string;
  private readonly filePath: string;
  private readonly tmpPath: string;
  private writeQueue: Promise<void> = Promise.resolve();

  constructor(customDataDir?: string) {
    const baseDir = customDataDir
      ? path.resolve(customDataDir)
      : process.env.DATA_DIR
        ? path.resolve(process.env.DATA_DIR)
        : path.resolve(process.cwd(), 'data');
    this.dataDir = baseDir;
    this.filePath = assertInsideDir(this.dataDir, path.join(this.dataDir, 'writing-store.json'));
    this.tmpPath = assertInsideDir(this.dataDir, path.join(this.dataDir, 'writing-store.json.tmp'));
  }

  getDataFilePath(): string {
    return this.filePath;
  }

  async ensureInitialized(): Promise<WritingStore> {
    await fs.mkdir(this.dataDir, { recursive: true });
    try {
      const raw = await fs.readFile(this.filePath, 'utf-8');
      return sanitizeWritingStore(JSON.parse(raw));
    } catch {
      const empty = createEmptyWritingStore();
      await this.persist(empty);
      return empty;
    }
  }

  async read(): Promise<WritingStore> {
    return this.ensureInitialized();
  }

  async mutate<T>(
    mutator: (current: WritingStore) => Promise<{ store: WritingStore; result: T }> | { store: WritingStore; result: T }
  ): Promise<T> {
    let outcome!: T;
    const next = this.writeQueue.then(async () => {
      const current = await this.ensureInitialized();
      const { store, result } = await mutator(current);
      store.updatedAt = new Date().toISOString();
      await this.persist(store);
      outcome = result;
    });
    this.writeQueue = next.catch(() => {});
    await next;
    return outcome;
  }

  async replaceStore(rawStore: unknown): Promise<WritingStore> {
    return this.mutate(() => {
      const sanitized = sanitizeWritingStore(rawStore);
      return { store: sanitized, result: sanitized };
    });
  }

  private async persist(store: WritingStore): Promise<void> {
    await fs.mkdir(this.dataDir, { recursive: true });
    const serialized = JSON.stringify(store, null, 2);
    await fs.writeFile(this.tmpPath, serialized, 'utf-8');
    await fs.rename(this.tmpPath, this.filePath);
  }
}

export function validateCreateProjectPayload(raw: unknown): {
  title: string;
  genre: string;
  logline: string;
  targetWordCount: number;
  dailyWordGoal: number;
  exportFolderPath?: string;
} {
  const body = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const title = cleanText(body.title, 160) || 'Untitled Story';
  const genre = cleanText(body.genre, 80);
  const logline = cleanLongText(body.logline, 1200).trim();
  const targetWordCount = Number.isFinite(Number(body.targetWordCount))
    ? Math.max(0, Math.min(2_000_000, Math.round(Number(body.targetWordCount))))
    : 50000;
  const dailyWordGoal = Number.isFinite(Number(body.dailyWordGoal))
    ? Math.max(0, Math.min(100_000, Math.round(Number(body.dailyWordGoal))))
    : 500;
  const exportFolderPath = cleanText(body.exportFolderPath, 400) || undefined;
  return {
    title,
    genre,
    logline,
    targetWordCount,
    dailyWordGoal,
    ...(exportFolderPath ? { exportFolderPath } : {}),
  };
}

export function applyDailyWordDelta(
  logs: Record<string, number>,
  previousWords: number,
  nextWords: number
): Record<string, number> {
  const delta = nextWords - previousWords;
  if (delta <= 0) return logs;
  const today = getTodayDateKey();
  return {
    ...logs,
    [today]: Math.min(500_000, (logs[today] ?? 0) + delta),
  };
}

export async function exportWritingProjectToFolder(options: {
  folderPath: string;
  project: WritingProject;
  chapters: WritingChapter[];
  scenes: WritingScene[];
  cards: StoryBibleCard[];
  format: 'html' | 'md' | 'txt';
}): Promise<{ exportedDir: string; fileCount: number }> {
  const cleanFolder = sanitizeVaultPath(options.folderPath);
  if (!cleanFolder) {
    throw new Error('Export folder path is required');
  }
  if (process.platform !== 'win32' && /^[a-zA-Z]:[\\/]/.test(cleanFolder)) {
    throw new Error(
      'Windows folder paths can only be written when running the Tempo desktop app on Windows. Use Download Export instead.'
    );
  }

  const rootResolved = path.resolve(cleanFolder);
  const projectSlug = (toSafeMarkdownBaseName(options.project.title) || 'Untitled Story').slice(0, 80);
  const projectDir = assertInsideVaultDir(rootResolved, path.join(rootResolved, projectSlug));
  const chaptersDir = assertInsideVaultDir(projectDir, path.join(projectDir, 'Chapters'));

  await fs.mkdir(chaptersDir, { recursive: true });

  const sortedChapters = [...options.chapters].sort((a, b) => a.order - b.order);
  const scenesByChapter = new Map<string, WritingScene[]>();
  for (const sc of options.scenes) {
    const arr = scenesByChapter.get(sc.chapterId) ?? [];
    arr.push(sc);
    scenesByChapter.set(sc.chapterId, arr);
  }
  for (const arr of scenesByChapter.values()) {
    arr.sort((a, b) => a.order - b.order);
  }

  let fileCount = 0;
  const compiledSections: Array<{
    chapterTitle?: string;
    sceneTitle?: string;
    contentHtml: string;
  }> = [];

  for (let cIdx = 0; cIdx < sortedChapters.length; cIdx++) {
    const chapter = sortedChapters[cIdx];
    const chScenes = scenesByChapter.get(chapter.id) ?? [];
    const prefix = String(cIdx + 1).padStart(2, '0');
    const safeChName = (toSafeMarkdownBaseName(chapter.title) || `Chapter ${cIdx + 1}`).slice(0, 70);

    if (options.format === 'html') {
      const htmlDoc = buildWordCompatibleHtmlDocument({
        title: `${options.project.title} — ${chapter.title}`,
        subtitle: chapter.summary || undefined,
        sections: chScenes.map((s) => ({
          sceneTitle: s.title,
          contentHtml: s.contentHtml,
        })),
      });
      const dest = assertInsideVaultDir(chaptersDir, path.join(chaptersDir, `${prefix} - ${safeChName}.html`));
      await fs.writeFile(dest, htmlDoc, 'utf-8');
      fileCount++;
    } else if (options.format === 'md') {
      const parts = [`# ${chapter.title}`, ''];
      if (chapter.summary) {
        parts.push(`> ${chapter.summary.replace(/\n/g, '\n> ')}`, '');
      }
      for (const s of chScenes) {
        parts.push(`## ${s.title}`, '', htmlToMarkdown(s.contentHtml), '');
      }
      const dest = assertInsideVaultDir(chaptersDir, path.join(chaptersDir, `${prefix} - ${safeChName}.md`));
      await fs.writeFile(dest, parts.join('\n').trim() + '\n', 'utf-8');
      fileCount++;
    } else {
      const parts = [chapter.title.toUpperCase(), ''];
      for (const s of chScenes) {
        parts.push(`--- ${s.title} ---`, '', htmlToPlainText(s.contentHtml), '');
      }
      const dest = assertInsideVaultDir(chaptersDir, path.join(chaptersDir, `${prefix} - ${safeChName}.txt`));
      await fs.writeFile(dest, parts.join('\n').trim() + '\n', 'utf-8');
      fileCount++;
    }

    chScenes.forEach((s, sIdx) => {
      compiledSections.push({
        chapterTitle: sIdx === 0 ? chapter.title : undefined,
        sceneTitle: s.title,
        contentHtml: s.contentHtml,
      });
    });
  }

  // Write compiled full manuscript
  if (options.format === 'html') {
    const compiledHtml = buildWordCompatibleHtmlDocument({
      title: options.project.title,
      subtitle: options.project.logline || undefined,
      sections: compiledSections,
    });
    const dest = assertInsideVaultDir(projectDir, path.join(projectDir, `${projectSlug} - Full Manuscript.html`));
    await fs.writeFile(dest, compiledHtml, 'utf-8');
    fileCount++;
  } else if (options.format === 'md') {
    const mdLines = [`# ${options.project.title}`, ''];
    if (options.project.logline) mdLines.push(`*${options.project.logline}*`, '');
    for (const sec of compiledSections) {
      if (sec.chapterTitle) mdLines.push(`## ${sec.chapterTitle}`, '');
      if (sec.sceneTitle) mdLines.push(`### ${sec.sceneTitle}`, '');
      mdLines.push(htmlToMarkdown(sec.contentHtml), '');
    }
    const dest = assertInsideVaultDir(projectDir, path.join(projectDir, `${projectSlug} - Full Manuscript.md`));
    await fs.writeFile(dest, mdLines.join('\n').trim() + '\n', 'utf-8');
    fileCount++;
  } else {
    const txtLines = [options.project.title.toUpperCase(), ''];
    if (options.project.logline) txtLines.push(options.project.logline, '');
    for (const sec of compiledSections) {
      if (sec.chapterTitle) txtLines.push(`\n=== ${sec.chapterTitle} ===\n`);
      if (sec.sceneTitle) txtLines.push(`--- ${sec.sceneTitle} ---`);
      txtLines.push(htmlToPlainText(sec.contentHtml), '');
    }
    const dest = assertInsideVaultDir(projectDir, path.join(projectDir, `${projectSlug} - Full Manuscript.txt`));
    await fs.writeFile(dest, txtLines.join('\n').trim() + '\n', 'utf-8');
    fileCount++;
  }

  // Write Story Bible & Outline summary file
  const bibleLines = [`# ${options.project.title} — Outline & Story Bible`, ''];
  if (options.project.genre) bibleLines.push(`Genre: ${options.project.genre}`);
  if (options.project.logline) bibleLines.push(`Logline: ${options.project.logline}`);
  bibleLines.push('', '## Chapters & Scene Outlines', '');
  for (const ch of sortedChapters) {
    bibleLines.push(`### ${ch.title}`);
    if (ch.summary) bibleLines.push(ch.summary, '');
    const chScenes = scenesByChapter.get(ch.id) ?? [];
    for (const sc of chScenes) {
      bibleLines.push(`- **${sc.title}** (${sc.status}, ${sc.wordCount} words)`);
      if (sc.outlineNotes) bibleLines.push(`  - Outline: ${sc.outlineNotes.replace(/\n/g, ' ')}`);
      if (sc.storyNotes) bibleLines.push(`  - Notes: ${sc.storyNotes.replace(/\n/g, ' ')}`);
    }
    bibleLines.push('');
  }
  if (options.cards.length > 0) {
    bibleLines.push('## Story Bible Cards', '');
    for (const card of options.cards) {
      bibleLines.push(`### ${card.name} (${card.category})`);
      if (card.roleOrTagline) bibleLines.push(`*${card.roleOrTagline}*`);
      if (card.summary) bibleLines.push(card.summary);
      if (card.details) bibleLines.push('', card.details);
      bibleLines.push('');
    }
  }
  const bibleDest = assertInsideVaultDir(
    projectDir,
    path.join(projectDir, `Outline & Story Bible.md`)
  );
  await fs.writeFile(bibleDest, bibleLines.join('\n').trim() + '\n', 'utf-8');
  fileCount++;

  return { exportedDir: projectDir, fileCount };
}

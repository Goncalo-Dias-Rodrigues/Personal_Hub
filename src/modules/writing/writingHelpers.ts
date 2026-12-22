import type { WritingChapter, WritingProject, WritingScene } from '../../shared/types/index.ts';

export function htmlToPlainTextClient(html: string): string {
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

export function countWordsAndCharsClient(html: string): {
  wordCount: number;
  characterCount: number;
} {
  const text = htmlToPlainTextClient(html);
  if (!text) return { wordCount: 0, characterCount: 0 };
  const words = text.split(/\s+/).filter(Boolean);
  return {
    wordCount: words.length,
    characterCount: text.length,
  };
}

export function formatReadingTime(wordCount: number): string {
  if (wordCount <= 0) return '0 min read';
  const mins = Math.max(1, Math.ceil(wordCount / 225));
  return `${mins} min read`;
}

export function htmlToMarkdownClient(html: string): string {
  if (!html) return '';
  const stripInline = (str: string) =>
    str
      .replace(/<[^>]+>/g, '')
      .replace(/&nbsp;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .trim();

  const inlineFmt = (str: string) =>
    str
      .replace(/<br\s*\/?>/gi, '  \n')
      .replace(/<(strong|b)[^>]*>([\s\S]*?)<\/\1>/gi, '**$2**')
      .replace(/<(em|i)[^>]*>([\s\S]*?)<\/\1>/gi, '*$2*')
      .replace(/<(s|del)[^>]*>([\s\S]*?)<\/\1>/gi, '~~$2~~')
      .replace(/<u[^>]*>([\s\S]*?)<\/u>/gi, '<u>$1</u>')
      .replace(/<mark[^>]*>([\s\S]*?)<\/mark>/gi, '==$1==');

  let md = html;
  md = md.replace(/<hr\s*\/?>/gi, '\n\n---\n\n');
  md = md.replace(/<h1[^>]*>([\s\S]*?)<\/h1>/gi, (_, inner) => `\n# ${stripInline(inner)}\n\n`);
  md = md.replace(/<h2[^>]*>([\s\S]*?)<\/h2>/gi, (_, inner) => `\n## ${stripInline(inner)}\n\n`);
  md = md.replace(/<h3[^>]*>([\s\S]*?)<\/h3>/gi, (_, inner) => `\n### ${stripInline(inner)}\n\n`);
  md = md.replace(/<blockquote[^>]*>([\s\S]*?)<\/blockquote>/gi, (_, inner) => {
    const text = inlineFmt(inner).replace(/<\/?p[^>]*>/gi, '\n').trim();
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
      items.map((m) => `- ${inlineFmt(m[1]).replace(/<\/?p[^>]*>/gi, '').trim()}`).join('\n') +
      '\n\n'
    );
  });
  md = md.replace(/<ol[^>]*>([\s\S]*?)<\/ol>/gi, (_, inner) => {
    const items = [...inner.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/gi)];
    return (
      '\n' +
      items
        .map((m, idx) => `${idx + 1}. ${inlineFmt(m[1]).replace(/<\/?p[^>]*>/gi, '').trim()}`)
        .join('\n') +
      '\n\n'
    );
  });
  md = md.replace(/<p[^>]*>([\s\S]*?)<\/p>/gi, (_, inner) => {
    const line = inlineFmt(inner).trim();
    return line ? `${line}\n\n` : '\n';
  });

  md = inlineFmt(md)
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");

  return md.replace(/\n{3,}/g, '\n\n').trim();
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildClientWordHtml(input: {
  title: string;
  subtitle?: string;
  sections: Array<{ chapterTitle?: string; sceneTitle?: string; contentHtml: string }>;
}): string {
  const body = input.sections
    .map((sec) => {
      const parts: string[] = [];
      if (sec.chapterTitle) parts.push(`<h1 class="chapter-title">${escapeHtml(sec.chapterTitle)}</h1>`);
      if (sec.sceneTitle) parts.push(`<h2 class="scene-title">${escapeHtml(sec.sceneTitle)}</h2>`);
      parts.push(sec.contentHtml || '<p></p>');
      return `<section>${parts.join('\n')}</section>`;
    })
    .join('\n<hr />\n');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(input.title)}</title>
  <style>
    body { font-family: Georgia, 'Times New Roman', serif; max-width: 740px; margin: 48px auto; padding: 0 24px; line-height: 1.75; color: #18181b; background: #fff; font-size: 16px; }
    h1.doc-title { font-size: 2.1em; margin-bottom: 0.25em; }
    p.doc-subtitle { color: #52525b; font-style: italic; margin-top: 0; margin-bottom: 2em; }
    h1.chapter-title { font-size: 1.6em; margin-top: 2em; page-break-before: always; }
    h2.scene-title { font-size: 1.2em; color: #3f3f46; margin-top: 1.3em; }
    blockquote { border-left: 3px solid #d4d4d8; padding-left: 1em; color: #3f3f46; font-style: italic; }
    hr { border: none; border-top: 1px solid #e4e4e7; margin: 2em auto; width: 40%; }
    mark { background-color: #fef08a; padding: 0 2px; }
  </style>
</head>
<body>
  <h1 class="doc-title">${escapeHtml(input.title)}</h1>
  ${input.subtitle ? `<p class="doc-subtitle">${escapeHtml(input.subtitle)}</p>` : ''}
  ${body}
</body>
</html>`;
}

export function triggerTextDownload(
  fileName: string,
  content: string,
  mimeType: string
): void {
  const safeBase =
    fileName
      .trim()
      .replace(/[<>:"/\\|?*]+/g, ' ')
      .trim() || 'story-export';
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = safeBase;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportStoryFileInBrowser(options: {
  scope: 'scene' | 'manuscript';
  format: 'html' | 'md' | 'txt';
  project: WritingProject;
  chapters: WritingChapter[];
  scenes: WritingScene[];
  activeScene?: WritingScene;
}): void {
  const safeTitle =
    options.project.title.trim().replace(/[<>:"/\\|?*]+/g, ' ').trim() || 'Story';

  if (options.scope === 'scene' && options.activeScene) {
    const sc = options.activeScene;
    const safeScene = sc.title.trim().replace(/[<>:"/\\|?*]+/g, ' ').trim() || 'Scene';
    if (options.format === 'html') {
      const html = buildClientWordHtml({
        title: `${options.project.title} — ${sc.title}`,
        sections: [{ contentHtml: sc.contentHtml }],
      });
      triggerTextDownload(`${safeTitle} - ${safeScene}.html`, html, 'text/html;charset=utf-8');
    } else if (options.format === 'md') {
      const md = `# ${sc.title}\n\n${htmlToMarkdownClient(sc.contentHtml)}\n`;
      triggerTextDownload(`${safeTitle} - ${safeScene}.md`, md, 'text/markdown;charset=utf-8');
    } else {
      const txt = `${sc.title}\n\n${htmlToPlainTextClient(sc.contentHtml)}\n`;
      triggerTextDownload(`${safeTitle} - ${safeScene}.txt`, txt, 'text/plain;charset=utf-8');
    }
    return;
  }

  const sortedChapters = [...options.chapters].sort((a, b) => a.order - b.order);
  const scenesByChap = new Map<string, WritingScene[]>();
  for (const s of options.scenes) {
    const list = scenesByChap.get(s.chapterId) ?? [];
    list.push(s);
    scenesByChap.set(s.chapterId, list);
  }
  for (const list of scenesByChap.values()) {
    list.sort((a, b) => a.order - b.order);
  }

  const sections: Array<{ chapterTitle?: string; sceneTitle?: string; contentHtml: string }> = [];
  for (const ch of sortedChapters) {
    const list = scenesByChap.get(ch.id) ?? [];
    list.forEach((sc, idx) => {
      sections.push({
        chapterTitle: idx === 0 ? ch.title : undefined,
        sceneTitle: sc.title,
        contentHtml: sc.contentHtml,
      });
    });
  }

  if (options.format === 'html') {
    const html = buildClientWordHtml({
      title: options.project.title,
      subtitle: options.project.logline || undefined,
      sections,
    });
    triggerTextDownload(`${safeTitle} - Manuscript.html`, html, 'text/html;charset=utf-8');
  } else if (options.format === 'md') {
    const lines = [`# ${options.project.title}`, ''];
    if (options.project.logline) lines.push(`*${options.project.logline}*`, '');
    for (const sec of sections) {
      if (sec.chapterTitle) lines.push(`## ${sec.chapterTitle}`, '');
      if (sec.sceneTitle) lines.push(`### ${sec.sceneTitle}`, '');
      lines.push(htmlToMarkdownClient(sec.contentHtml), '');
    }
    triggerTextDownload(`${safeTitle} - Manuscript.md`, lines.join('\n'), 'text/markdown;charset=utf-8');
  } else {
    const lines = [options.project.title.toUpperCase(), ''];
    if (options.project.logline) lines.push(options.project.logline, '');
    for (const sec of sections) {
      if (sec.chapterTitle) lines.push(`\n=== ${sec.chapterTitle} ===\n`);
      if (sec.sceneTitle) lines.push(`--- ${sec.sceneTitle} ---`);
      lines.push(htmlToPlainTextClient(sec.contentHtml), '');
    }
    triggerTextDownload(`${safeTitle} - Manuscript.txt`, lines.join('\n'), 'text/plain;charset=utf-8');
  }
}

export interface DiffLineItem {
  kind: 'same' | 'added' | 'removed';
  text: string;
}

export function computeParagraphDiff(
  snapshotHtml: string,
  currentHtml: string
): DiffLineItem[] {
  const oldParas = htmlToPlainTextClient(snapshotHtml)
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean);
  const newParas = htmlToPlainTextClient(currentHtml)
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean);

  // Simple LCS paragraph diff so writers can quickly see changed paragraphs
  const m = oldParas.length;
  const n = newParas.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (oldParas[i] === newParas[j]) {
        dp[i][j] = 1 + dp[i + 1][j + 1];
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  const out: DiffLineItem[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (oldParas[i] === newParas[j]) {
      out.push({ kind: 'same', text: oldParas[i] });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      out.push({ kind: 'removed', text: oldParas[i] });
      i++;
    } else {
      out.push({ kind: 'added', text: newParas[j] });
      j++;
    }
  }
  while (i < m) {
    out.push({ kind: 'removed', text: oldParas[i++] });
  }
  while (j < n) {
    out.push({ kind: 'added', text: newParas[j++] });
  }
  return out;
}

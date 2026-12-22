import { Download, FolderOutput, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import type {
  StoryBibleCard,
  WritingCardCategory,
  WritingChapter,
  WritingProject,
  WritingScene,
} from '../../shared/types/index.ts';
import { exportStoryFileInBrowser } from './writingHelpers.ts';

interface ProjectModalProps {
  open: boolean;
  editingProject?: WritingProject | null;
  onClose: () => void;
  onSave: (payload: {
    title: string;
    genre: string;
    logline: string;
    targetWordCount: number;
    dailyWordGoal: number;
    exportFolderPath?: string;
  }) => Promise<void>;
}

export function WritingProjectModal({
  open,
  editingProject,
  onClose,
  onSave,
}: ProjectModalProps) {
  const [title, setTitle] = useState('');
  const [genre, setGenre] = useState('');
  const [logline, setLogline] = useState('');
  const [targetWordCount, setTargetWordCount] = useState('50000');
  const [dailyWordGoal, setDailyWordGoal] = useState('500');
  const [exportFolderPath, setExportFolderPath] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editingProject) {
      setTitle(editingProject.title);
      setGenre(editingProject.genre);
      setLogline(editingProject.logline);
      setTargetWordCount(String(editingProject.targetWordCount));
      setDailyWordGoal(String(editingProject.dailyWordGoal));
      setExportFolderPath(editingProject.exportFolderPath ?? '');
    } else {
      setTitle('');
      setGenre('');
      setLogline('');
      setTargetWordCount('50000');
      setDailyWordGoal('500');
      setExportFolderPath('');
    }
  }, [open, editingProject]);

  if (!open) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      await onSave({
        title: title.trim(),
        genre: genre.trim(),
        logline: logline.trim(),
        targetWordCount: Math.max(0, Number(targetWordCount) || 0),
        dailyWordGoal: Math.max(0, Number(dailyWordGoal) || 0),
        exportFolderPath: exportFolderPath.trim() || undefined,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={editingProject ? 'Edit story project' : 'Create story project'}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
    >
      <div className="w-full max-w-lg rounded-xl bg-[#0D1320] border border-white/[0.1] shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between">
          <h2 className="font-display text-base font-semibold text-slate-100">
            {editingProject ? 'Project Settings' : 'New Story Project'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06]"
          >
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-300">
              Story Title
            </label>
            <input
              type="text"
              required
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. The Clockmaker's Almanac"
              className="w-full px-3 py-2 rounded-lg text-sm bg-[#141C2B] text-slate-100 border border-white/[0.1] focus:outline-none focus:border-blue-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-300">
                Genre / Format
              </label>
              <input
                type="text"
                value={genre}
                onChange={(e) => setGenre(e.target.value)}
                placeholder="Fantasy, Short Story…"
                className="w-full px-3 py-2 rounded-lg text-sm bg-[#141C2B] text-slate-100 border border-white/[0.1] focus:outline-none focus:border-blue-500"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-300">
                Project Word Goal
              </label>
              <input
                type="number"
                min={0}
                max={2000000}
                value={targetWordCount}
                onChange={(e) => setTargetWordCount(e.target.value)}
                className="w-full px-3 py-2 rounded-lg text-sm font-mono-tabular bg-[#141C2B] text-slate-100 border border-white/[0.1] focus:outline-none focus:border-blue-500"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-300">
                Daily Word Goal
              </label>
              <input
                type="number"
                min={0}
                max={100000}
                value={dailyWordGoal}
                onChange={(e) => setDailyWordGoal(e.target.value)}
                className="w-full px-3 py-2 rounded-lg text-sm font-mono-tabular bg-[#141C2B] text-slate-100 border border-white/[0.1] focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-300">
              Premise / Logline
            </label>
            <textarea
              rows={3}
              value={logline}
              onChange={(e) => setLogline(e.target.value)}
              placeholder="A brief summary of what this story or outline explores…"
              className="w-full px-3 py-2 rounded-lg text-sm bg-[#141C2B] text-slate-100 border border-white/[0.1] focus:outline-none focus:border-blue-500 resize-y"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-300">
              Optional Local Export Folder
            </label>
            <input
              type="text"
              value={exportFolderPath}
              onChange={(e) => setExportFolderPath(e.target.value)}
              placeholder="e.g. C:\Users\You\Documents\Stories"
              className="w-full px-3 py-2 rounded-lg text-xs font-mono-tabular bg-[#141C2B] text-slate-200 border border-white/[0.1] focus:outline-none focus:border-blue-500"
            />
            <p className="text-[11px] text-slate-400">
              Your drafts and rich formatting are always saved automatically in Tempo storage. Set a folder here if you also want one-click folder exports on your computer.
            </p>
          </div>

          <div className="pt-2 flex items-center justify-end gap-2 border-t border-white/[0.08]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-xs font-medium text-slate-300 hover:text-white bg-[#141C2B] hover:bg-[#1C273C] border border-white/[0.08]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || !title.trim()}
              className="px-4 py-2 rounded-lg text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 disabled:opacity-50"
            >
              {saving ? 'Saving…' : editingProject ? 'Save Changes' : 'Create Project'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface StoryBibleModalProps {
  open: boolean;
  editingCard?: StoryBibleCard | null;
  defaultCategory?: WritingCardCategory;
  onClose: () => void;
  onSave: (payload: {
    category: WritingCardCategory;
    name: string;
    roleOrTagline: string;
    summary: string;
    details: string;
    tags: string[];
  }) => Promise<void>;
}

export function StoryBibleCardModal({
  open,
  editingCard,
  defaultCategory = 'character',
  onClose,
  onSave,
}: StoryBibleModalProps) {
  const [category, setCategory] = useState<WritingCardCategory>(defaultCategory);
  const [name, setName] = useState('');
  const [roleOrTagline, setRoleOrTagline] = useState('');
  const [summary, setSummary] = useState('');
  const [details, setDetails] = useState('');
  const [tagsRaw, setTagsRaw] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editingCard) {
      setCategory(editingCard.category);
      setName(editingCard.name);
      setRoleOrTagline(editingCard.roleOrTagline);
      setSummary(editingCard.summary);
      setDetails(editingCard.details);
      setTagsRaw(editingCard.tags.join(', '));
    } else {
      setCategory(defaultCategory);
      setName('');
      setRoleOrTagline('');
      setSummary('');
      setDetails('');
      setTagsRaw('');
    }
  }, [open, editingCard, defaultCategory]);

  if (!open) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      const tags = tagsRaw
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);
      await onSave({
        category,
        name: name.trim(),
        roleOrTagline: roleOrTagline.trim(),
        summary: summary.trim(),
        details: details.trim(),
        tags,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={editingCard ? 'Edit Story Bible card' : 'New Story Bible card'}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
    >
      <div className="w-full max-w-lg rounded-xl bg-[#0D1320] border border-white/[0.1] shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between">
          <h2 className="font-display text-base font-semibold text-slate-100">
            {editingCard ? 'Edit Story Bible Card' : 'New Story Bible Card'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06]"
          >
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-300">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as WritingCardCategory)}
                className="w-full px-3 py-2 rounded-lg text-sm bg-[#141C2B] text-slate-100 border border-white/[0.1] focus:outline-none focus:border-blue-500"
              >
                <option value="character">Character</option>
                <option value="setting">Setting / Location</option>
                <option value="worldbuilding">Worldbuilding / Lore</option>
                <option value="plot">Plot Thread</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-300">Name</label>
              <input
                type="text"
                required
                autoFocus
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Elena Vance"
                className="w-full px-3 py-2 rounded-lg text-sm bg-[#141C2B] text-slate-100 border border-white/[0.1] focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-300">
              Role or One-Line Tag
            </label>
            <input
              type="text"
              value={roleOrTagline}
              onChange={(e) => setRoleOrTagline(e.target.value)}
              placeholder="e.g. Reluctant archivist · Speaks in metaphors"
              className="w-full px-3 py-2 rounded-lg text-sm bg-[#141C2B] text-slate-100 border border-white/[0.1] focus:outline-none focus:border-blue-500"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-300">
              Quick Reference Summary
            </label>
            <textarea
              rows={2}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Key facts you want visible while drafting…"
              className="w-full px-3 py-2 rounded-lg text-sm bg-[#141C2B] text-slate-100 border border-white/[0.1] focus:outline-none focus:border-blue-500 resize-y"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-300">
              Full Notes, Motivation & Details
            </label>
            <textarea
              rows={4}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="Backstory, sensory details, rules, relationships…"
              className="w-full px-3 py-2 rounded-lg text-sm bg-[#141C2B] text-slate-100 border border-white/[0.1] focus:outline-none focus:border-blue-500 resize-y"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-300">
              Tags (comma-separated)
            </label>
            <input
              type="text"
              value={tagsRaw}
              onChange={(e) => setTagsRaw(e.target.value)}
              placeholder="protagonist, act-1, northern-city"
              className="w-full px-3 py-2 rounded-lg text-xs bg-[#141C2B] text-slate-200 border border-white/[0.1] focus:outline-none focus:border-blue-500"
            />
          </div>

          <div className="pt-2 flex items-center justify-end gap-2 border-t border-white/[0.08]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-xs font-medium text-slate-300 hover:text-white bg-[#141C2B] hover:bg-[#1C273C] border border-white/[0.08]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || !name.trim()}
              className="px-4 py-2 rounded-lg text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 disabled:opacity-50"
            >
              {saving ? 'Saving…' : editingCard ? 'Save Card' : 'Create Card'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface ExportModalProps {
  open: boolean;
  project: WritingProject;
  chapters: WritingChapter[];
  scenes: WritingScene[];
  activeScene?: WritingScene;
  onClose: () => void;
  onExportFolder: (folderPath: string, format: 'html' | 'md' | 'txt') => Promise<void>;
}

export function WritingExportModal({
  open,
  project,
  chapters,
  scenes,
  activeScene,
  onClose,
  onExportFolder,
}: ExportModalProps) {
  const [scope, setScope] = useState<'manuscript' | 'scene'>('manuscript');
  const [format, setFormat] = useState<'html' | 'md' | 'txt'>('html');
  const [folderPath, setFolderPath] = useState(project.exportFolderPath ?? '');
  const [exportingFolder, setExportingFolder] = useState(false);

  useEffect(() => {
    if (open) {
      setFolderPath(project.exportFolderPath ?? '');
    }
  }, [open, project.exportFolderPath]);

  if (!open) return null;

  async function handleFolderExport(e: FormEvent) {
    e.preventDefault();
    if (!folderPath.trim()) return;
    setExportingFolder(true);
    try {
      await onExportFolder(folderPath.trim(), format);
      onClose();
    } finally {
      setExportingFolder(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Export writing project"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
    >
      <div className="w-full max-w-lg rounded-xl bg-[#0D1320] border border-white/[0.1] shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between">
          <h2 className="font-display text-base font-semibold text-slate-100">
            Export Story & Outlines
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06]"
          >
            <X size={16} />
          </button>
        </div>

        <div className="p-5 space-y-5">
          <div className="space-y-2">
            <label className="block text-xs font-medium text-slate-300">Format</label>
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'html' as const, label: 'Word / Rich HTML', desc: 'Keeps all formatting' },
                { id: 'md' as const, label: 'Markdown (.md)', desc: 'Clean headings & text' },
                { id: 'txt' as const, label: 'Plain Text (.txt)', desc: 'Universal text' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setFormat(opt.id)}
                  className={`p-2.5 rounded-lg border text-left transition-colors ${
                    format === opt.id
                      ? 'bg-blue-600/20 border-blue-500 text-slate-100'
                      : 'bg-[#141C2B] border-white/[0.08] text-slate-300 hover:border-white/[0.16]'
                  }`}
                >
                  <div className="text-xs font-semibold">{opt.label}</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">{opt.desc}</div>
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2 pt-2 border-t border-white/[0.08]">
            <label className="block text-xs font-medium text-slate-300">
              Download Single File
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-lg bg-[#141C2B] border border-white/[0.08] p-0.5">
                <button
                  type="button"
                  onClick={() => setScope('manuscript')}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium ${
                    scope === 'manuscript'
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Full Manuscript
                </button>
                <button
                  type="button"
                  disabled={!activeScene}
                  onClick={() => setScope('scene')}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium disabled:opacity-40 ${
                    scope === 'scene'
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Current Scene
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  exportStoryFileInBrowser({
                    scope,
                    format,
                    project,
                    chapters,
                    scenes,
                    activeScene,
                  });
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500"
              >
                <Download size={14} />
                <span>Download File</span>
              </button>
            </div>
          </div>

          <form onSubmit={handleFolderExport} className="space-y-2.5 pt-3 border-t border-white/[0.08]">
            <label className="block text-xs font-medium text-slate-300">
              Export Full Project Folder (Chapters + Manuscript + Outline & Story Bible)
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={folderPath}
                onChange={(e) => setFolderPath(e.target.value)}
                placeholder="e.g. C:\Users\You\Documents\Stories"
                className="flex-1 min-w-0 px-3 py-2 rounded-lg text-xs font-mono-tabular bg-[#141C2B] text-slate-100 border border-white/[0.1] focus:outline-none focus:border-blue-500"
              />
              <button
                type="submit"
                disabled={exportingFolder || !folderPath.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-slate-100 bg-[#141C2B] hover:bg-[#1C273C] border border-white/[0.12] disabled:opacity-40 shrink-0"
              >
                <FolderOutput size={14} />
                <span>{exportingFolder ? 'Exporting…' : 'Sync Folder'}</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

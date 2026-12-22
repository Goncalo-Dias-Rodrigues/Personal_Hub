import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  CalendarPlus,
  Camera,
  ChevronDown,
  ChevronRight,
  Download,
  Edit3,
  Feather,
  FolderPlus,
  Minimize2,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Plus,
  Settings2,
  Target,
  Trash2,
  Type,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useCalendar } from '../../context/CalendarContext.tsx';
import type {
  StoryBibleCard,
  WritingCardCategory,
  WritingChapter,
  WritingFontFamily,
  WritingProject,
  WritingScene,
  WritingSceneStatus,
  WritingStore,
} from '../../shared/types/index.ts';
import { getTodayKey } from '../../shared/utils/dateUtils.ts';
import { countWordsAndCharsClient, formatReadingTime } from './writingHelpers.ts';
import { WritingCompanionPanel } from './WritingCompanionPanel';
import type { CompanionTab } from './WritingCompanionPanel';
import { WritingRichEditor } from './WritingRichEditor';
import {
  StoryBibleCardModal,
  WritingExportModal,
  WritingProjectModal,
} from './WritingStudioModals';

interface WritingViewProps {
  createProjectSignal: number;
  onScheduleWritingSession: (preset: { title: string; description: string }) => void;
}

const SCENE_STATUS_LABELS: Record<WritingSceneStatus, string> = {
  outline: 'Outline',
  draft: 'Draft',
  revising: 'Revising',
  final: 'Final',
};

export function WritingView({
  createProjectSignal,
  onScheduleWritingSession,
}: WritingViewProps) {
  const { showToast, reloadRevision } = useCalendar();

  const [store, setStore] = useState<WritingStore | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [binderOpen, setBinderOpen] = useState(true);
  const [companionOpen, setCompanionOpen] = useState(true);
  const [companionTab, setCompanionTab] = useState<CompanionTab>('outline');
  const [focusMode, setFocusMode] = useState(false);
  const [typewriterMode, setTypewriterMode] = useState(false);

  const [saveState, setSaveState] = useState<'saved' | 'saving' | 'unsaved'>('saved');
  const [contentRevision, setContentRevision] = useState(0);

  const [projectModal, setProjectModal] = useState<{
    open: boolean;
    editing?: WritingProject | null;
  }>({ open: false });
  const [cardModal, setCardModal] = useState<{
    open: boolean;
    editing?: StoryBibleCard | null;
    defaultCat?: WritingCardCategory;
  }>({ open: false });
  const [exportModalOpen, setExportModalOpen] = useState(false);

  const [editingChapterId, setEditingChapterId] = useState<string | null>(null);
  const [editingChapterTitle, setEditingChapterTitle] = useState('');

  const normalScrollRef = useRef<HTMLDivElement | null>(null);
  const focusScrollRef = useRef<HTMLDivElement | null>(null);

  const pendingScenePatchRef = useRef<{
    sceneId: string;
    patch: Partial<WritingScene>;
    timer: number;
  } | null>(null);

  const loadStore = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await fetch('/api/writing');
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Failed to load writing workspace');
      setStore(data as WritingStore);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to load Writing Studio');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadStore();
  }, [loadStore, reloadRevision]);

  // Triggered by top-bar primary button ("New Story")
  const prevSignalRef = useRef(createProjectSignal);
  useEffect(() => {
    if (createProjectSignal > prevSignalRef.current) {
      prevSignalRef.current = createProjectSignal;
      setProjectModal({ open: true, editing: null });
    }
  }, [createProjectSignal]);

  // Escape exits Focus Mode
  useEffect(() => {
    if (!focusMode) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setFocusMode(false);
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [focusMode]);

  const activeProject = useMemo(() => {
    if (!store || store.projects.length === 0) return undefined;
    return (
      store.projects.find((p) => p.id === store.activeProjectId) ?? store.projects[0]
    );
  }, [store]);

  const projectChapters = useMemo(() => {
    if (!store || !activeProject) return [];
    return store.chapters
      .filter((c) => c.projectId === activeProject.id)
      .sort((a, b) => a.order - b.order);
  }, [store, activeProject]);

  const projectScenes = useMemo(() => {
    if (!store || !activeProject) return [];
    return store.scenes
      .filter((s) => s.projectId === activeProject.id)
      .sort((a, b) => a.order - b.order);
  }, [store, activeProject]);

  const projectCards = useMemo(() => {
    if (!store || !activeProject) return [];
    return store.cards.filter((c) => c.projectId === activeProject.id);
  }, [store, activeProject]);

  const projectSnapshots = useMemo(() => {
    if (!store || !activeProject) return [];
    return store.snapshots.filter((sn) => sn.projectId === activeProject.id);
  }, [store, activeProject]);

  const activeScene = useMemo(() => {
    if (!activeProject || projectScenes.length === 0) return undefined;
    if (activeProject.activeSceneId) {
      const found = projectScenes.find((s) => s.id === activeProject.activeSceneId);
      if (found) return found;
    }
    const firstChapter = projectChapters[0];
    if (firstChapter) {
      const chScene = projectScenes.find((s) => s.chapterId === firstChapter.id);
      if (chScene) return chScene;
    }
    return projectScenes[0];
  }, [activeProject, projectChapters, projectScenes]);

  const activeChapter = useMemo(() => {
    if (!activeScene) return projectChapters[0];
    return projectChapters.find((c) => c.id === activeScene.chapterId);
  }, [activeScene, projectChapters]);

  const projectWordCount = useMemo(
    () => projectScenes.reduce((sum, s) => sum + (s.wordCount || 0), 0),
    [projectScenes]
  );

  const todayWords = useMemo(() => {
    if (!store) return 0;
    return store.dailyWordLogs[getTodayKey()] ?? 0;
  }, [store]);

  const flushPendingSceneSave = useCallback(async () => {
    const pending = pendingScenePatchRef.current;
    if (!pending) return;
    window.clearTimeout(pending.timer);
    pendingScenePatchRef.current = null;
    setSaveState('saving');
    try {
      const res = await fetch(`/api/writing/scenes/${encodeURIComponent(pending.sceneId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(pending.patch),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          scene: WritingScene;
          dailyWordLogs: Record<string, number>;
        };
        setStore((prev) =>
          prev
            ? {
                ...prev,
                scenes: prev.scenes.map((s) =>
                  s.id === data.scene.id ? data.scene : s
                ),
                dailyWordLogs: data.dailyWordLogs,
              }
            : prev
        );
      }
      setSaveState('saved');
    } catch {
      setSaveState('unsaved');
    }
  }, []);

  useEffect(() => {
    return () => {
      if (pendingScenePatchRef.current) {
        window.clearTimeout(pendingScenePatchRef.current.timer);
      }
    };
  }, []);

  const queueScenePatch = useCallback(
    (sceneId: string, patch: Partial<WritingScene>) => {
      // Optimistic client update
      setStore((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          scenes: prev.scenes.map((s) => {
            if (s.id !== sceneId) return s;
            const nextHtml = patch.contentHtml !== undefined ? patch.contentHtml : s.contentHtml;
            const counts =
              patch.contentHtml !== undefined
                ? countWordsAndCharsClient(nextHtml)
                : { wordCount: s.wordCount, characterCount: s.characterCount };
            return {
              ...s,
              ...patch,
              wordCount: counts.wordCount,
              characterCount: counts.characterCount,
            };
          }),
        };
      });
      setSaveState('unsaved');

      const existing = pendingScenePatchRef.current;
      if (existing && existing.sceneId === sceneId) {
        window.clearTimeout(existing.timer);
        const merged = { ...existing.patch, ...patch };
        const timer = window.setTimeout(() => {
          void flushPendingSceneSave();
        }, 650);
        pendingScenePatchRef.current = { sceneId, patch: merged, timer };
      } else {
        if (existing) {
          void flushPendingSceneSave();
        }
        const timer = window.setTimeout(() => {
          void flushPendingSceneSave();
        }, 650);
        pendingScenePatchRef.current = { sceneId, patch, timer };
      }
    },
    [flushPendingSceneSave]
  );

  const handleSelectProject = async (projectId: string) => {
    await flushPendingSceneSave();
    setStore((prev) => (prev ? { ...prev, activeProjectId: projectId } : prev));
    setContentRevision((r) => r + 1);
    await fetch('/api/writing/active-project', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ projectId }),
    }).catch(() => {});
  };

  const handleSelectScene = async (sceneId: string) => {
    if (activeScene?.id === sceneId) return;
    await flushPendingSceneSave();
    if (!activeProject) return;
    setStore((prev) =>
      prev
        ? {
            ...prev,
            projects: prev.projects.map((p) =>
              p.id === activeProject.id ? { ...p, activeSceneId: sceneId } : p
            ),
          }
        : prev
    );
    setContentRevision((r) => r + 1);
    await fetch(`/api/writing/projects/${encodeURIComponent(activeProject.id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ activeSceneId: sceneId }),
    }).catch(() => {});
  };

  const handleSaveProjectModal = async (payload: {
    title: string;
    genre: string;
    logline: string;
    targetWordCount: number;
    dailyWordGoal: number;
    exportFolderPath?: string;
  }) => {
    if (projectModal.editing) {
      const res = await fetch(
        `/api/writing/projects/${encodeURIComponent(projectModal.editing.id)}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }
      );
      const updated = await res.json();
      if (!res.ok) throw new Error(updated?.error || 'Failed to update project');
      setStore((prev) =>
        prev
          ? {
              ...prev,
              projects: prev.projects.map((p) =>
                p.id === updated.id ? (updated as WritingProject) : p
              ),
            }
          : prev
      );
      showToast('Project settings saved');
    } else {
      await flushPendingSceneSave();
      const res = await fetch('/api/writing/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const nextStore = await res.json();
      if (!res.ok) throw new Error(nextStore?.error || 'Failed to create project');
      setStore(nextStore as WritingStore);
      setContentRevision((r) => r + 1);
      showToast(`Created "${payload.title}"`);
    }
  };

  const handleDeleteProject = async (project: WritingProject) => {
    const res = await fetch(`/api/writing/projects/${encodeURIComponent(project.id)}`, {
      method: 'DELETE',
    });
    const nextStore = await res.json();
    if (!res.ok) {
      showToast(nextStore?.error || 'Could not delete project', { tone: 'error' });
      return;
    }
    setStore(nextStore as WritingStore);
    setContentRevision((r) => r + 1);
    showToast(`Deleted "${project.title}"`);
  };

  const handleCreateChapter = async () => {
    if (!activeProject) return;
    await flushPendingSceneSave();
    const res = await fetch('/api/writing/chapters', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        projectId: activeProject.id,
        title: `Chapter ${projectChapters.length + 1}`,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data?.error || 'Failed to add chapter', { tone: 'error' });
      return;
    }
    const { chapter, firstScene } = data as {
      chapter: WritingChapter;
      firstScene: WritingScene;
    };
    setStore((prev) =>
      prev
        ? {
            ...prev,
            chapters: [...prev.chapters, chapter],
            scenes: [...prev.scenes, firstScene],
            projects: prev.projects.map((p) =>
              p.id === activeProject.id ? { ...p, activeSceneId: firstScene.id } : p
            ),
          }
        : prev
    );
    setContentRevision((r) => r + 1);
  };

  const handleUpdateChapter = async (
    chapterId: string,
    patch: Partial<Pick<WritingChapter, 'title' | 'summary' | 'collapsed'>>
  ) => {
    setStore((prev) =>
      prev
        ? {
            ...prev,
            chapters: prev.chapters.map((c) =>
              c.id === chapterId ? { ...c, ...patch } : c
            ),
          }
        : prev
    );
    await fetch(`/api/writing/chapters/${encodeURIComponent(chapterId)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    }).catch(() => {});
  };

  const handleDeleteChapter = async (chapterId: string) => {
    if (projectChapters.length <= 1) {
      showToast('A project must keep at least one chapter', { tone: 'error' });
      return;
    }
    const res = await fetch(`/api/writing/chapters/${encodeURIComponent(chapterId)}`, {
      method: 'DELETE',
    });
    const nextStore = await res.json();
    if (!res.ok) return;
    setStore(nextStore as WritingStore);
    setContentRevision((r) => r + 1);
  };

  const handleCreateScene = async (chapterId: string) => {
    if (!activeProject) return;
    await flushPendingSceneSave();
    const chCount = projectScenes.filter((s) => s.chapterId === chapterId).length;
    const res = await fetch('/api/writing/scenes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        projectId: activeProject.id,
        chapterId,
        title: `Scene ${chCount + 1}`,
      }),
    });
    const created = (await res.json()) as WritingScene;
    if (!res.ok) return;
    setStore((prev) =>
      prev
        ? {
            ...prev,
            scenes: [...prev.scenes, created],
            projects: prev.projects.map((p) =>
              p.id === activeProject.id ? { ...p, activeSceneId: created.id } : p
            ),
          }
        : prev
    );
    setContentRevision((r) => r + 1);
  };

  const handleDeleteScene = async (sceneId: string) => {
    if (projectScenes.length <= 1) {
      showToast('Keep at least one scene in the project', { tone: 'error' });
      return;
    }
    const res = await fetch(`/api/writing/scenes/${encodeURIComponent(sceneId)}`, {
      method: 'DELETE',
    });
    if (!res.ok) return;
    setStore((prev) =>
      prev
        ? {
            ...prev,
            scenes: prev.scenes.filter((s) => s.id !== sceneId),
          }
        : prev
    );
    setContentRevision((r) => r + 1);
  };

  const handleMoveScene = async (chapterId: string, sceneId: string, dir: -1 | 1) => {
    const chScenes = projectScenes
      .filter((s) => s.chapterId === chapterId)
      .sort((a, b) => a.order - b.order);
    const idx = chScenes.findIndex((s) => s.id === sceneId);
    const targetIdx = idx + dir;
    if (idx === -1 || targetIdx < 0 || targetIdx >= chScenes.length) return;
    const reordered = [...chScenes];
    const [moved] = reordered.splice(idx, 1);
    reordered.splice(targetIdx, 0, moved);
    const items = reordered.map((s, order) => ({ id: s.id, order }));
    const orderMap = new Map(items.map((it) => [it.id, it.order]));

    setStore((prev) =>
      prev
        ? {
            ...prev,
            scenes: prev.scenes.map((s) =>
              orderMap.has(s.id) ? { ...s, order: orderMap.get(s.id)! } : s
            ),
          }
        : prev
    );
    await fetch('/api/writing/scenes/reorder', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items }),
    }).catch(() => {});
  };

  const handleSaveCardModal = async (payload: {
    category: WritingCardCategory;
    name: string;
    roleOrTagline: string;
    summary: string;
    details: string;
    tags: string[];
  }) => {
    if (!activeProject) return;
    if (cardModal.editing) {
      const res = await fetch(
        `/api/writing/cards/${encodeURIComponent(cardModal.editing.id)}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }
      );
      const updated = (await res.json()) as StoryBibleCard;
      if (!res.ok) throw new Error('Failed to update card');
      setStore((prev) =>
        prev
          ? {
              ...prev,
              cards: prev.cards.map((c) => (c.id === updated.id ? updated : c)),
            }
          : prev
      );
      showToast(`Updated "${updated.name}"`);
    } else {
      const res = await fetch('/api/writing/cards', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectId: activeProject.id, ...payload }),
      });
      const created = (await res.json()) as StoryBibleCard;
      if (!res.ok) throw new Error('Failed to create card');
      setStore((prev) =>
        prev ? { ...prev, cards: [created, ...prev.cards] } : prev
      );
      showToast(`Added "${created.name}" to Story Bible`);
    }
  };

  const handleDeleteCard = async (cardId: string) => {
    const res = await fetch(`/api/writing/cards/${encodeURIComponent(cardId)}`, {
      method: 'DELETE',
    });
    if (!res.ok) return;
    setStore((prev) =>
      prev
        ? {
            ...prev,
            cards: prev.cards.filter((c) => c.id !== cardId),
            scenes: prev.scenes.map((s) => ({
              ...s,
              linkedCardIds: s.linkedCardIds.filter((id) => id !== cardId),
            })),
          }
        : prev
    );
  };

  const handleCreateSnapshot = async (label: string) => {
    if (!activeScene) return;
    await flushPendingSceneSave();
    const res = await fetch('/api/writing/snapshots', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sceneId: activeScene.id,
        label,
        contentHtml: activeScene.contentHtml,
      }),
    });
    const snap = await res.json();
    if (!res.ok) {
      showToast(snap?.error || 'Failed to save snapshot', { tone: 'error' });
      return;
    }
    setStore((prev) =>
      prev ? { ...prev, snapshots: [snap, ...prev.snapshots] } : prev
    );
    showToast(`Saved snapshot "${snap.label}"`);
  };

  const handleRestoreSnapshot = async (snapshotId: string) => {
    await flushPendingSceneSave();
    const res = await fetch(
      `/api/writing/snapshots/${encodeURIComponent(snapshotId)}/restore`,
      { method: 'POST' }
    );
    const data = await res.json();
    if (!res.ok) {
      showToast(data?.error || 'Could not restore snapshot', { tone: 'error' });
      return;
    }
    const { scene, snapshots } = data as {
      scene: WritingScene;
      snapshots: WritingViewStoreSnapshots;
    };
    setStore((prev) =>
      prev
        ? {
            ...prev,
            scenes: prev.scenes.map((s) => (s.id === scene.id ? scene : s)),
            snapshots,
          }
        : prev
    );
    setContentRevision((r) => r + 1);
    showToast('Revision restored (current draft auto-saved as a backup snapshot)');
  };

  const handleDeleteSnapshot = async (snapshotId: string) => {
    const res = await fetch(
      `/api/writing/snapshots/${encodeURIComponent(snapshotId)}`,
      { method: 'DELETE' }
    );
    if (!res.ok) return;
    setStore((prev) =>
      prev
        ? {
            ...prev,
            snapshots: prev.snapshots.filter((s) => s.id !== snapshotId),
          }
        : prev
    );
  };

  const handleUpdateTypography = async (patch: {
    preferredFont?: WritingFontFamily;
    preferredFontSize?: number;
  }) => {
    if (!activeProject) return;
    setStore((prev) =>
      prev
        ? {
            ...prev,
            projects: prev.projects.map((p) =>
              p.id === activeProject.id ? { ...p, ...patch } : p
            ),
          }
        : prev
    );
    await fetch(`/api/writing/projects/${encodeURIComponent(activeProject.id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    }).catch(() => {});
  };

  const handleExportFolder = async (
    folderPath: string,
    format: 'html' | 'md' | 'txt'
  ) => {
    if (!activeProject) return;
    await flushPendingSceneSave();
    const res = await fetch('/api/writing/export-folder', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        projectId: activeProject.id,
        folderPath,
        format,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data?.error || 'Folder export failed', { tone: 'error' });
      throw new Error(data?.error || 'Folder export failed');
    }
    setStore((prev) =>
      prev
        ? {
            ...prev,
            projects: prev.projects.map((p) =>
              p.id === activeProject.id ? { ...p, exportFolderPath: folderPath } : p
            ),
          }
        : prev
    );
    showToast(`Exported ${data.fileCount} files to ${data.exportedDir}`);
  };

  if (loading) {
    return (
      <div className="h-full p-6 grid grid-cols-[260px_1fr_320px] gap-4 bg-[#090D16]">
        <div className="rounded-xl bg-[#0D1320] animate-pulse" />
        <div className="rounded-xl bg-[#0D1320] animate-pulse" />
        <div className="rounded-xl bg-[#0D1320] animate-pulse" />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="h-full flex flex-col items-center justify-center p-8 text-center space-y-3 bg-[#090D16]">
        <p className="text-sm text-rose-300">{loadError}</p>
        <button
          type="button"
          onClick={() => void loadStore()}
          className="px-4 py-2 rounded-lg text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500"
        >
          Retry
        </button>
      </div>
    );
  }

  // Zero-state welcome when user has no stories yet
  if (!activeProject) {
    return (
      <div className="h-full overflow-y-auto bg-[#090D16] flex items-center justify-center p-6">
        <div className="max-w-xl w-full rounded-2xl bg-[#0D1320] border border-white/[0.08] p-8 space-y-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 text-xs font-medium text-blue-300">
              <Feather size={15} />
              <span>Hobby Mode · Writing Studio</span>
            </div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-slate-50">
              Write stories, drafts, and outlines in one calm space
            </h1>
            <p className="text-sm text-slate-400 leading-relaxed">
              Format naturally like Word or Google Docs with chapters, scenes, side-by-side outlines, Story Bible cards, revision snapshots, and distraction-free typewriter mode.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="p-3.5 rounded-xl bg-[#111827] border border-white/[0.06] space-y-1">
              <div className="font-semibold text-slate-100">Word-Style Formatting</div>
              <p className="text-slate-400 leading-relaxed">
                Headings, bold, italics, alignment, highlights, quotes, and scene breaks—no Markdown needed.
              </p>
            </div>
            <div className="p-3.5 rounded-xl bg-[#111827] border border-white/[0.06] space-y-1">
              <div className="font-semibold text-slate-100">Outline & Story Bible</div>
              <p className="text-slate-400 leading-relaxed">
                Keep scene beats, characters, and locations open side-by-side as you write.
              </p>
            </div>
            <div className="p-3.5 rounded-xl bg-[#111827] border border-white/[0.06] space-y-1">
              <div className="font-semibold text-slate-100">Snapshots & Goals</div>
              <p className="text-slate-400 leading-relaxed">
                Save draft checkpoints, compare edits, and track your daily writing targets.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => setProjectModal({ open: true, editing: null })}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 transition-colors"
            >
              <Plus size={15} />
              <span>Create First Story Project</span>
            </button>
          </div>
        </div>

        <WritingProjectModal
          open={projectModal.open}
          editingProject={projectModal.editing}
          onClose={() => setProjectModal({ open: false })}
          onSave={handleSaveProjectModal}
        />
      </div>
    );
  }

  const projectProgressPct =
    activeProject.targetWordCount > 0
      ? Math.min(100, Math.round((projectWordCount / activeProject.targetWordCount) * 100))
      : 0;
  const dailyProgressPct =
    activeProject.dailyWordGoal > 0
      ? Math.min(100, Math.round((todayWords / activeProject.dailyWordGoal) * 100))
      : 0;

  return (
    <div className="h-full flex bg-[#090D16] text-slate-100 min-h-0 overflow-hidden">
      {/* LEFT BINDER: Projects, Word Goals, Chapters & Scenes */}
      {binderOpen && (
        <aside
          aria-label="Story binder"
          className="w-64 xl:w-72 shrink-0 h-full border-r border-white/[0.08] bg-[#0B101B] flex flex-col min-h-0"
        >
          {/* Project Switcher */}
          <div className="p-3 border-b border-white/[0.08] space-y-2 shrink-0">
            <div className="flex items-center gap-1.5">
              <select
                aria-label="Active story project"
                value={activeProject.id}
                onChange={(e) => void handleSelectProject(e.target.value)}
                className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-[#141C2B] text-slate-100 border border-white/[0.1] focus:outline-none focus:border-blue-500 truncate"
              >
                {store?.projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setProjectModal({ open: true, editing: null })}
                title="New story project"
                aria-label="New story project"
                className="p-1.5 rounded-lg bg-[#141C2B] hover:bg-[#1C273C] text-slate-300 hover:text-white border border-white/[0.08] shrink-0"
              >
                <Plus size={14} />
              </button>
              <button
                type="button"
                onClick={() => setProjectModal({ open: true, editing: activeProject })}
                title="Project settings"
                aria-label="Project settings"
                className="p-1.5 rounded-lg bg-[#141C2B] hover:bg-[#1C273C] text-slate-300 hover:text-white border border-white/[0.08] shrink-0"
              >
                <Settings2 size={14} />
              </button>
            </div>

            {/* Word Goal Progress Bars */}
            <div className="space-y-2 pt-1 text-[11px]">
              <div className="space-y-1">
                <div className="flex items-center justify-between text-slate-400">
                  <span className="inline-flex items-center gap-1">
                    <BookOpen size={11} />
                    <span>Manuscript</span>
                  </span>
                  <span className="font-mono-tabular text-slate-200">
                    {projectWordCount.toLocaleString()}
                    {activeProject.targetWordCount > 0
                      ? ` / ${activeProject.targetWordCount.toLocaleString()}`
                      : ' words'}
                  </span>
                </div>
                {activeProject.targetWordCount > 0 && (
                  <div className="h-1.5 rounded-full bg-[#141C2B] overflow-hidden">
                    <div
                      className="h-full bg-blue-500 transition-all duration-300"
                      style={{ width: `${projectProgressPct}%` }}
                    />
                  </div>
                )}
              </div>

              {activeProject.dailyWordGoal > 0 && (
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-slate-400">
                    <span className="inline-flex items-center gap-1">
                      <Target size={11} />
                      <span>Today</span>
                    </span>
                    <span className="font-mono-tabular text-slate-200">
                      {todayWords.toLocaleString()} /{' '}
                      {activeProject.dailyWordGoal.toLocaleString()}
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-[#141C2B] overflow-hidden">
                    <div
                      className="h-full bg-emerald-500 transition-all duration-300"
                      style={{ width: `${dailyProgressPct}%` }}
                    />
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Chapters & Scenes Tree */}
          <div className="flex-1 min-h-0 overflow-y-auto p-2.5 space-y-2">
            <div className="px-1 flex items-center justify-between">
              <span className="text-[11px] font-semibold text-slate-400">
                Chapters & Scenes
              </span>
              <button
                type="button"
                onClick={() => void handleCreateChapter()}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-400 hover:text-blue-300"
              >
                <FolderPlus size={12} />
                <span>Add Chapter</span>
              </button>
            </div>

            {projectChapters.map((chapter) => {
              const chScenes = projectScenes
                .filter((s) => s.chapterId === chapter.id)
                .sort((a, b) => a.order - b.order);
              const chWords = chScenes.reduce((sum, s) => sum + (s.wordCount || 0), 0);

              return (
                <div
                  key={chapter.id}
                  className="rounded-lg bg-[#0D1320] border border-white/[0.06] overflow-hidden"
                >
                  <div className="px-2 py-1.5 flex items-center justify-between gap-1 group">
                    <button
                      type="button"
                      onClick={() =>
                        void handleUpdateChapter(chapter.id, {
                          collapsed: !chapter.collapsed,
                        })
                      }
                      aria-label={chapter.collapsed ? 'Expand chapter' : 'Collapse chapter'}
                      className="p-0.5 text-slate-400 hover:text-white shrink-0"
                    >
                      {chapter.collapsed ? (
                        <ChevronRight size={13} />
                      ) : (
                        <ChevronDown size={13} />
                      )}
                    </button>

                    {editingChapterId === chapter.id ? (
                      <input
                        type="text"
                        autoFocus
                        value={editingChapterTitle}
                        onChange={(e) => setEditingChapterTitle(e.target.value)}
                        onBlur={() => {
                          if (editingChapterTitle.trim()) {
                            void handleUpdateChapter(chapter.id, {
                              title: editingChapterTitle.trim(),
                            });
                          }
                          setEditingChapterId(null);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.currentTarget.blur();
                          } else if (e.key === 'Escape') {
                            setEditingChapterId(null);
                          }
                        }}
                        className="flex-1 min-w-0 px-1.5 py-0.5 rounded text-xs bg-[#141C2B] text-white border border-blue-500 focus:outline-none"
                      />
                    ) : (
                      <button
                        type="button"
                        onDoubleClick={() => {
                          setEditingChapterId(chapter.id);
                          setEditingChapterTitle(chapter.title);
                        }}
                        onClick={() =>
                          void handleUpdateChapter(chapter.id, {
                            collapsed: !chapter.collapsed,
                          })
                        }
                        className="flex-1 min-w-0 text-left text-xs font-semibold text-slate-200 truncate"
                      >
                        {chapter.title}
                      </button>
                    )}

                    <span className="font-mono-tabular text-[10px] text-slate-500 shrink-0">
                      {chWords}w
                    </span>

                    <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingChapterId(chapter.id);
                          setEditingChapterTitle(chapter.title);
                        }}
                        title="Rename chapter"
                        aria-label={`Rename ${chapter.title}`}
                        className="p-1 rounded text-slate-400 hover:text-white"
                      >
                        <Edit3 size={11} />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleCreateScene(chapter.id)}
                        title="Add scene to chapter"
                        aria-label={`Add scene to ${chapter.title}`}
                        className="p-1 rounded text-slate-400 hover:text-blue-300"
                      >
                        <Plus size={12} />
                      </button>
                      {projectChapters.length > 1 && (
                        <button
                          type="button"
                          onClick={() => void handleDeleteChapter(chapter.id)}
                          title="Delete chapter"
                          aria-label={`Delete ${chapter.title}`}
                          className="p-1 rounded text-slate-400 hover:text-rose-300"
                        >
                          <Trash2 size={11} />
                        </button>
                      )}
                    </div>
                  </div>

                  {!chapter.collapsed && (
                    <div className="px-1.5 pb-1.5 space-y-1 border-t border-white/[0.04] pt-1">
                      {chScenes.map((scene, sIdx) => {
                        const isActive = activeScene?.id === scene.id;
                        return (
                          <div
                            key={scene.id}
                            className={`group/sc flex items-center justify-between gap-1 px-2 py-1.5 rounded-md transition-colors ${
                              isActive
                                ? 'bg-blue-600/25 border border-blue-500/40 text-white'
                                : 'text-slate-300 hover:bg-white/[0.04] border border-transparent'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => void handleSelectScene(scene.id)}
                              className="flex-1 min-w-0 text-left space-y-0.5"
                            >
                              <div className="text-xs font-medium truncate">
                                {scene.title}
                              </div>
                              <div className="flex items-center gap-1.5 text-[10px] text-slate-400">
                                <span>{SCENE_STATUS_LABELS[scene.status]}</span>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono-tabular">{scene.wordCount}w</span>
                              </div>
                            </button>

                            <div className="flex items-center gap-0.5 opacity-0 group-hover/sc:opacity-100 focus-within:opacity-100 shrink-0">
                              {sIdx > 0 && (
                                <button
                                  type="button"
                                  onClick={() => void handleMoveScene(chapter.id, scene.id, -1)}
                                  aria-label="Move scene up"
                                  className="p-0.5 text-slate-400 hover:text-white"
                                >
                                  <ArrowUp size={11} />
                                </button>
                              )}
                              {sIdx < chScenes.length - 1 && (
                                <button
                                  type="button"
                                  onClick={() => void handleMoveScene(chapter.id, scene.id, 1)}
                                  aria-label="Move scene down"
                                  className="p-0.5 text-slate-400 hover:text-white"
                                >
                                  <ArrowDown size={11} />
                                </button>
                              )}
                              {projectScenes.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteScene(scene.id)}
                                  aria-label={`Delete ${scene.title}`}
                                  className="p-0.5 text-slate-400 hover:text-rose-300"
                                >
                                  <Trash2 size={11} />
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                      <button
                        type="button"
                        onClick={() => void handleCreateScene(chapter.id)}
                        className="w-full px-2 py-1 rounded text-[11px] text-slate-400 hover:text-slate-200 hover:bg-white/[0.04] flex items-center gap-1"
                      >
                        <Plus size={11} />
                        <span>New Scene</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Binder Footer */}
          <div className="p-2.5 border-t border-white/[0.08] flex items-center justify-between gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setExportModalOpen(true)}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[#141C2B] hover:bg-[#1C273C] text-slate-200 border border-white/[0.08]"
            >
              <Download size={12} />
              <span>Export</span>
            </button>
            {(store?.projects.length ?? 0) > 1 && (
              <button
                type="button"
                onClick={() => void handleDeleteProject(activeProject)}
                title="Delete current story project"
                aria-label="Delete current story project"
                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-300 hover:bg-rose-500/10 border border-white/[0.08]"
              >
                <Trash2 size={13} />
              </button>
            )}
          </div>
        </aside>
      )}

      {/* CENTER MANUSCRIPT WORKSPACE */}
      <div className="flex-1 min-w-0 h-full flex flex-col bg-[#090D16] min-h-0">
        {/* Scene Header & Live Metrics Bar */}
        <div className="px-4 py-2.5 border-b border-white/[0.08] bg-[#0D1320] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setBinderOpen((b) => !b)}
              aria-label={binderOpen ? 'Hide story binder' : 'Show story binder'}
              title={binderOpen ? 'Hide binder' : 'Show binder'}
              className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-white/[0.06] shrink-0"
            >
              {binderOpen ? <PanelLeftClose size={15} /> : <PanelLeftOpen size={15} />}
            </button>

            {activeScene ? (
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <input
                  type="text"
                  aria-label="Scene title"
                  value={activeScene.title}
                  onChange={(e) => queueScenePatch(activeScene.id, { title: e.target.value })}
                  className="min-w-0 flex-1 max-w-sm bg-transparent font-display text-sm font-semibold text-slate-50 focus:outline-none border-b border-transparent focus:border-blue-500 truncate"
                />
                <select
                  aria-label="Scene draft status"
                  value={activeScene.status}
                  onChange={(e) =>
                    queueScenePatch(activeScene.id, {
                      status: e.target.value as WritingSceneStatus,
                    })
                  }
                  className="px-2 py-1 rounded-md text-[11px] font-medium bg-[#141C2B] text-slate-200 border border-white/[0.08] focus:outline-none focus:border-blue-500 shrink-0"
                >
                  <option value="outline">Outline</option>
                  <option value="draft">Draft</option>
                  <option value="revising">Revising</option>
                  <option value="final">Final</option>
                </select>
              </div>
            ) : (
              <span className="text-xs text-slate-400">No scene selected</span>
            )}
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {activeScene && (
              <div className="hidden lg:flex items-center gap-2 text-xs text-slate-400 font-mono-tabular">
                <span>{activeScene.wordCount.toLocaleString()} words</span>
                <span aria-hidden="true">·</span>
                <span>{formatReadingTime(activeScene.wordCount)}</span>
                <span aria-hidden="true">·</span>
                <span
                  className={
                    saveState === 'saving'
                      ? 'text-blue-300'
                      : saveState === 'unsaved'
                        ? 'text-amber-300'
                        : 'text-slate-400'
                  }
                >
                  {saveState === 'saving'
                    ? 'Saving…'
                    : saveState === 'unsaved'
                      ? 'Editing'
                      : 'Saved'}
                </span>
              </div>
            )}

            {activeScene && (
              <button
                type="button"
                onClick={() => void handleCreateSnapshot('')}
                title="Save a revision snapshot of this scene"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[#141C2B] hover:bg-[#1C273C] text-slate-200 border border-white/[0.08] whitespace-nowrap"
              >
                <Camera size={13} />
                <span className="hidden sm:inline">Snapshot</span>
              </button>
            )}

            <button
              type="button"
              onClick={() =>
                onScheduleWritingSession({
                  title: `Write: ${activeProject.title}`,
                  description: activeScene
                    ? `Scene: ${activeScene.title} (${activeProject.dailyWordGoal} word daily goal)`
                    : activeProject.logline,
                })
              }
              title="Schedule a writing session on your Tempo Calendar"
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[#141C2B] hover:bg-[#1C273C] text-slate-200 border border-white/[0.08] whitespace-nowrap"
            >
              <CalendarPlus size={13} />
              <span>Schedule</span>
            </button>

            <button
              type="button"
              onClick={() => setCompanionOpen((c) => !c)}
              aria-label={companionOpen ? 'Hide companion panel' : 'Show companion panel'}
              title={
                companionOpen
                  ? 'Hide Outline, Story Bible & Snapshots'
                  : 'Show Outline, Story Bible & Snapshots'
              }
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                companionOpen
                  ? 'bg-blue-600/20 border-blue-500/40 text-blue-200'
                  : 'bg-[#141C2B] border-white/[0.08] text-slate-300 hover:text-white'
              }`}
            >
              {companionOpen ? (
                <PanelRightClose size={14} />
              ) : (
                <PanelRightOpen size={14} />
              )}
              <span className="hidden xl:inline">Notes & Bible</span>
            </button>
          </div>
        </div>

        {/* Rich Text Manuscript Editor */}
        {activeScene ? (
          <div
            ref={normalScrollRef}
            className="flex-1 min-h-0 overflow-y-auto bg-[#090D16]"
          >
            <WritingRichEditor
              sceneId={activeScene.id}
              contentHtml={activeScene.contentHtml}
              contentRevision={contentRevision}
              fontFamily={activeProject.preferredFont}
              fontSize={activeProject.preferredFontSize}
              typewriterMode={typewriterMode}
              focusMode={false}
              scrollContainerRef={normalScrollRef}
              onChangeHtml={(html) => queueScenePatch(activeScene.id, { contentHtml: html })}
              onChangeFontFamily={(font) => void handleUpdateTypography({ preferredFont: font })}
              onChangeFontSize={(size) => void handleUpdateTypography({ preferredFontSize: size })}
              onToggleTypewriter={() => setTypewriterMode((t) => !t)}
              onToggleFocusMode={() => setFocusMode(true)}
            />
          </div>
        ) : (
          <div className="flex-1 flex items-center justify-center p-6 text-sm text-slate-400">
            Select or create a scene in the binder to start writing.
          </div>
        )}
      </div>

      {/* RIGHT COMPANION DRAWER */}
      {companionOpen && (
        <WritingCompanionPanel
          activeTab={companionTab}
          onChangeTab={setCompanionTab}
          chapters={projectChapters}
          scenes={projectScenes}
          activeChapter={activeChapter}
          activeScene={activeScene}
          cards={projectCards}
          snapshots={projectSnapshots}
          onUpdateChapterSummary={(chapId, summary) =>
            void handleUpdateChapter(chapId, { summary })
          }
          onUpdateSceneMeta={(sceneId, patch) => queueScenePatch(sceneId, patch)}
          onSelectScene={(sceneId) => void handleSelectScene(sceneId)}
          onCreateCard={(defaultCat) =>
            setCardModal({ open: true, editing: null, defaultCat })
          }
          onEditCard={(card) => setCardModal({ open: true, editing: card })}
          onDeleteCard={handleDeleteCard}
          onCreateSnapshot={handleCreateSnapshot}
          onRestoreSnapshot={handleRestoreSnapshot}
          onDeleteSnapshot={handleDeleteSnapshot}
          onCloseDrawer={() => setCompanionOpen(false)}
        />
      )}

      {/* DISTRACTION-FREE FOCUS MODE OVERLAY */}
      {focusMode && activeScene && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Distraction-free focus writing mode"
          className="fixed inset-0 z-50 bg-[#090D16] flex flex-col"
        >
          {/* Quiet Top Bar */}
          <div className="px-6 py-3 flex items-center justify-between border-b border-white/[0.06] bg-[#0B101B]/80 backdrop-blur shrink-0">
            <div className="flex items-center gap-2 text-xs text-slate-300 min-w-0">
              <span className="font-display font-semibold text-slate-100 truncate">
                {activeProject.title}
              </span>
              <span aria-hidden="true" className="text-slate-600">
                ·
              </span>
              <span className="truncate text-slate-400">{activeScene.title}</span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setTypewriterMode((t) => !t)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs border transition-colors ${
                  typewriterMode
                    ? 'bg-blue-600/25 border-blue-500/50 text-blue-200'
                    : 'bg-[#141C2B] border-white/[0.08] text-slate-300 hover:text-white'
                }`}
              >
                <Type size={12} />
                <span>Typewriter Scroll</span>
              </button>
              <button
                type="button"
                onClick={() => void handleCreateSnapshot('Focus session checkpoint')}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs bg-[#141C2B] border border-white/[0.08] text-slate-300 hover:text-white"
              >
                <Camera size={12} />
                <span>Save Snapshot</span>
              </button>
              <button
                type="button"
                onClick={() => setFocusMode(false)}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white"
              >
                <Minimize2 size={12} />
                <span>Exit Focus (Esc)</span>
              </button>
            </div>
          </div>

          <div
            ref={focusScrollRef}
            className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-8 pt-6"
          >
            <div className="max-w-[78ch] mx-auto rounded-xl bg-[#0B101B]/40 border border-white/[0.05]">
              <WritingRichEditor
                sceneId={activeScene.id}
                contentHtml={activeScene.contentHtml}
                contentRevision={contentRevision}
                fontFamily={activeProject.preferredFont}
                fontSize={activeProject.preferredFontSize}
                typewriterMode={typewriterMode}
                focusMode={true}
                scrollContainerRef={focusScrollRef}
                onChangeHtml={(html) => queueScenePatch(activeScene.id, { contentHtml: html })}
                onChangeFontFamily={(font) => void handleUpdateTypography({ preferredFont: font })}
                onChangeFontSize={(size) => void handleUpdateTypography({ preferredFontSize: size })}
                onToggleTypewriter={() => setTypewriterMode((t) => !t)}
                onToggleFocusMode={() => setFocusMode(false)}
              />
            </div>
          </div>

          {/* Quiet Bottom Progress Strip */}
          <div className="px-6 py-2.5 border-t border-white/[0.06] bg-[#0B101B]/80 flex items-center justify-center gap-3 text-xs text-slate-400 font-mono-tabular shrink-0">
            <span>{activeScene.wordCount.toLocaleString()} words in scene</span>
            <span aria-hidden="true">·</span>
            <span>{formatReadingTime(activeScene.wordCount)}</span>
            {activeProject.dailyWordGoal > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span>
                  Today: {todayWords.toLocaleString()} /{' '}
                  {activeProject.dailyWordGoal.toLocaleString()} words
                </span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span>{saveState === 'saving' ? 'Saving…' : 'Saved'}</span>
          </div>
        </div>
      )}

      {/* MODALS */}
      <WritingProjectModal
        open={projectModal.open}
        editingProject={projectModal.editing}
        onClose={() => setProjectModal({ open: false })}
        onSave={handleSaveProjectModal}
      />

      <StoryBibleCardModal
        open={cardModal.open}
        editingCard={cardModal.editing}
        defaultCategory={cardModal.defaultCat}
        onClose={() => setCardModal({ open: false })}
        onSave={handleSaveCardModal}
      />

      <WritingExportModal
        open={exportModalOpen}
        project={activeProject}
        chapters={projectChapters}
        scenes={projectScenes}
        activeScene={activeScene}
        onClose={() => setExportModalOpen(false)}
        onExportFolder={handleExportFolder}
      />
    </div>
  );
}

type WritingViewStoreSnapshots = WritingStore['snapshots'];

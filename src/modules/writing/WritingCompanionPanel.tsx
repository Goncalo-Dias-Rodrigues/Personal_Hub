import {
  BookMarked,
  Camera,
  Check,
  ChevronDown,
  ChevronRight,
  Columns2,
  Edit3,
  Eye,
  FileText,
  History,
  ListTree,
  MapPin,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import type {
  StoryBibleCard,
  WritingCardCategory,
  WritingChapter,
  WritingScene,
  WritingSnapshot,
} from '../../shared/types/index.ts';
import { computeParagraphDiff, htmlToPlainTextClient } from './writingHelpers.ts';

export type CompanionTab = 'outline' | 'bible' | 'snapshots';

interface WritingCompanionPanelProps {
  activeTab: CompanionTab;
  onChangeTab: (tab: CompanionTab) => void;
  chapters: WritingChapter[];
  scenes: WritingScene[];
  activeChapter?: WritingChapter;
  activeScene?: WritingScene;
  cards: StoryBibleCard[];
  snapshots: WritingSnapshot[];
  onUpdateChapterSummary: (chapterId: string, summary: string) => void;
  onUpdateSceneMeta: (
    sceneId: string,
    patch: Partial<Pick<WritingScene, 'outlineNotes' | 'storyNotes' | 'linkedCardIds'>>
  ) => void;
  onSelectScene: (sceneId: string) => void;
  onCreateCard: (defaultCat?: WritingCardCategory) => void;
  onEditCard: (card: StoryBibleCard) => void;
  onDeleteCard: (cardId: string) => Promise<void>;
  onCreateSnapshot: (label: string) => Promise<void>;
  onRestoreSnapshot: (snapshotId: string) => Promise<void>;
  onDeleteSnapshot: (snapshotId: string) => Promise<void>;
  onCloseDrawer: () => void;
}

const CATEGORY_LABELS: Record<WritingCardCategory, string> = {
  character: 'Character',
  setting: 'Setting',
  worldbuilding: 'Lore',
  plot: 'Plot',
};

function CategoryIcon({ category }: { category: WritingCardCategory }) {
  if (category === 'character') return <Users size={13} className="text-blue-300 shrink-0" />;
  if (category === 'setting') return <MapPin size={13} className="text-emerald-300 shrink-0" />;
  if (category === 'worldbuilding') return <Sparkles size={13} className="text-amber-300 shrink-0" />;
  return <BookMarked size={13} className="text-violet-300 shrink-0" />;
}

export function WritingCompanionPanel({
  activeTab,
  onChangeTab,
  chapters,
  scenes,
  activeChapter,
  activeScene,
  cards,
  snapshots,
  onUpdateChapterSummary,
  onUpdateSceneMeta,
  onSelectScene,
  onCreateCard,
  onEditCard,
  onDeleteCard,
  onCreateSnapshot,
  onRestoreSnapshot,
  onDeleteSnapshot,
  onCloseDrawer,
}: WritingCompanionPanelProps) {
  const [showFullOutline, setShowFullOutline] = useState(false);
  const [cardSearch, setCardSearch] = useState('');
  const [cardFilter, setCardFilter] = useState<'all' | WritingCardCategory>('all');
  const [expandedCardId, setExpandedCardId] = useState<string | null>(null);

  const [snapshotLabel, setSnapshotLabel] = useState('');
  const [savingSnap, setSavingSnap] = useState(false);
  const [selectedSnapshotId, setSelectedSnapshotId] = useState<string | null>(null);
  const [snapshotViewMode, setSnapshotViewMode] = useState<'preview' | 'diff'>('diff');
  const [showAllProjectSnapshots, setShowAllProjectSnapshots] = useState(false);
  const [restoringId, setRestoringId] = useState<string | null>(null);

  const sortedChapters = useMemo(
    () => [...chapters].sort((a, b) => a.order - b.order),
    [chapters]
  );

  const linkedCards = useMemo(() => {
    if (!activeScene) return [];
    const linkedSet = new Set(activeScene.linkedCardIds);
    return cards.filter((c) => linkedSet.has(c.id));
  }, [cards, activeScene]);

  const filteredCards = useMemo(() => {
    const q = cardSearch.trim().toLowerCase();
    return cards.filter((card) => {
      if (cardFilter !== 'all' && card.category !== cardFilter) return false;
      if (!q) return true;
      return (
        card.name.toLowerCase().includes(q) ||
        card.roleOrTagline.toLowerCase().includes(q) ||
        card.summary.toLowerCase().includes(q) ||
        card.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [cards, cardFilter, cardSearch]);

  const visibleSnapshots = useMemo(() => {
    if (showAllProjectSnapshots || !activeScene) return snapshots;
    return snapshots.filter((sn) => sn.sceneId === activeScene.id);
  }, [snapshots, activeScene, showAllProjectSnapshots]);

  const selectedSnapshot = useMemo(
    () => snapshots.find((s) => s.id === selectedSnapshotId) ?? null,
    [snapshots, selectedSnapshotId]
  );

  const diffItems = useMemo(() => {
    if (!selectedSnapshot || !activeScene) return [];
    return computeParagraphDiff(selectedSnapshot.contentHtml, activeScene.contentHtml);
  }, [selectedSnapshot, activeScene]);

  async function handleAddSnapshot(e: FormEvent) {
    e.preventDefault();
    if (!activeScene) return;
    setSavingSnap(true);
    try {
      await onCreateSnapshot(snapshotLabel.trim());
      setSnapshotLabel('');
    } finally {
      setSavingSnap(false);
    }
  }

  function toggleLinkedCard(cardId: string) {
    if (!activeScene) return;
    const exists = activeScene.linkedCardIds.includes(cardId);
    const next = exists
      ? activeScene.linkedCardIds.filter((id) => id !== cardId)
      : [...activeScene.linkedCardIds, cardId];
    onUpdateSceneMeta(activeScene.id, { linkedCardIds: next });
  }

  return (
    <aside
      aria-label="Writing companion panel"
      className="w-80 xl:w-96 shrink-0 h-full border-l border-white/[0.08] bg-[#0B101B] flex flex-col min-h-0"
    >
      {/* Top Tabs */}
      <div className="px-3 py-2.5 border-b border-white/[0.08] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1 p-0.5 rounded-lg bg-[#090D16] border border-white/[0.06] flex-1 min-w-0">
          {[
            { id: 'outline' as const, label: 'Outline', icon: ListTree },
            { id: 'bible' as const, label: 'Story Bible', icon: Users },
            { id: 'snapshots' as const, label: 'Snapshots', icon: History },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onChangeTab(tab.id)}
                className={`flex-1 inline-flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-blue-600/30 text-white border border-blue-500/50'
                    : 'text-slate-400 hover:text-slate-100 border border-transparent'
                }`}
              >
                <Icon size={12} className="shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
        <button
          type="button"
          onClick={onCloseDrawer}
          aria-label="Close side panel"
          title="Hide companion panel"
          className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-white/[0.06] shrink-0"
        >
          <X size={14} />
        </button>
      </div>

      {/* Tab Body */}
      <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-5">
        {activeTab === 'outline' && (
          <>
            {!activeScene ? (
              <p className="text-xs text-slate-400">
                Select a scene to view and edit its linked outline and story notes.
              </p>
            ) : (
              <>
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-slate-200">
                      Scene Outline & Beats
                    </label>
                    <span className="text-[11px] text-slate-500 truncate max-w-[140px]">
                      {activeScene.title}
                    </span>
                  </div>
                  <textarea
                    rows={5}
                    value={activeScene.outlineNotes}
                    onChange={(e) =>
                      onUpdateSceneMeta(activeScene.id, { outlineNotes: e.target.value })
                    }
                    placeholder="What happens in this scene? Goal, conflict, turning point, or bulleted beats…"
                    className="w-full px-3 py-2 rounded-lg text-xs leading-relaxed bg-[#111827] text-slate-100 border border-white/[0.08] focus:outline-none focus:border-blue-500 resize-y"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-200">
                    Scratchpad & Story Notes
                  </label>
                  <textarea
                    rows={4}
                    value={activeScene.storyNotes}
                    onChange={(e) =>
                      onUpdateSceneMeta(activeScene.id, { storyNotes: e.target.value })
                    }
                    placeholder="Dialogue ideas, continuity reminders, research snippets…"
                    className="w-full px-3 py-2 rounded-lg text-xs leading-relaxed bg-[#111827] text-slate-100 border border-white/[0.08] focus:outline-none focus:border-blue-500 resize-y"
                  />
                </div>

                {activeChapter && (
                  <div className="space-y-1.5 pt-3 border-t border-white/[0.07]">
                    <label className="block text-xs font-semibold text-slate-200">
                      Chapter Arc — {activeChapter.title}
                    </label>
                    <textarea
                      rows={3}
                      value={activeChapter.summary}
                      onChange={(e) =>
                        onUpdateChapterSummary(activeChapter.id, e.target.value)
                      }
                      placeholder="Chapter-level outline or arc notes…"
                      className="w-full px-3 py-2 rounded-lg text-xs leading-relaxed bg-[#111827] text-slate-100 border border-white/[0.08] focus:outline-none focus:border-blue-500 resize-y"
                    />
                  </div>
                )}

                {/* Linked Story Bible Cards for quick reference */}
                <div className="space-y-2 pt-3 border-t border-white/[0.07]">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-200">
                      In This Scene ({linkedCards.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => onChangeTab('bible')}
                      className="text-[11px] text-blue-400 hover:text-blue-300"
                    >
                      Manage Cards
                    </button>
                  </div>

                  {cards.length === 0 ? (
                    <p className="text-[11px] text-slate-500">
                      Add Characters or Settings in the Story Bible tab to link them here.
                    </p>
                  ) : (
                    <>
                      <div className="flex flex-wrap gap-1.5">
                        {cards.map((card) => {
                          const linked = activeScene.linkedCardIds.includes(card.id);
                          return (
                            <button
                              key={card.id}
                              type="button"
                              onClick={() => toggleLinkedCard(card.id)}
                              className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] border transition-colors ${
                                linked
                                  ? 'bg-blue-600/20 border-blue-500/50 text-blue-100'
                                  : 'bg-[#141C2B] border-white/[0.08] text-slate-400 hover:text-slate-200'
                              }`}
                            >
                              {linked && <Check size={10} />}
                              <span>{card.name}</span>
                            </button>
                          );
                        })}
                      </div>

                      {linkedCards.length > 0 && (
                        <div className="space-y-2 pt-1">
                          {linkedCards.map((c) => (
                            <div
                              key={c.id}
                              className="p-2.5 rounded-lg bg-[#111827] border border-white/[0.07] space-y-1"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <CategoryIcon category={c.category} />
                                  <span className="text-xs font-medium text-slate-100 truncate">
                                    {c.name}
                                  </span>
                                </div>
                                <span className="text-[10px] text-slate-500 shrink-0">
                                  {CATEGORY_LABELS[c.category]}
                                </span>
                              </div>
                              {c.roleOrTagline && (
                                <p className="text-[11px] text-slate-400">{c.roleOrTagline}</p>
                              )}
                              {c.summary && (
                                <p className="text-[11px] text-slate-300 leading-relaxed">
                                  {c.summary}
                                </p>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </div>

                {/* Collapsible Full Story Outline */}
                <div className="pt-3 border-t border-white/[0.07] space-y-2">
                  <button
                    type="button"
                    onClick={() => setShowFullOutline((s) => !s)}
                    className="w-full flex items-center justify-between text-xs font-semibold text-slate-200 hover:text-white"
                  >
                    <span>Full Project Outline</span>
                    {showFullOutline ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                  </button>
                  {showFullOutline && (
                    <div className="space-y-3 pt-1">
                      {sortedChapters.map((ch) => {
                        const chScenes = scenes
                          .filter((s) => s.chapterId === ch.id)
                          .sort((a, b) => a.order - b.order);
                        return (
                          <div key={ch.id} className="space-y-1.5">
                            <div className="text-xs font-semibold text-slate-200">
                              {ch.title}
                            </div>
                            {ch.summary && (
                              <p className="text-[11px] text-slate-400 leading-relaxed">
                                {ch.summary}
                              </p>
                            )}
                            <ul className="space-y-1 pl-2 border-l border-white/[0.08]">
                              {chScenes.map((sc) => (
                                <li key={sc.id}>
                                  <button
                                    type="button"
                                    onClick={() => onSelectScene(sc.id)}
                                    className={`w-full text-left px-2 py-1 rounded text-[11px] transition-colors ${
                                      sc.id === activeScene?.id
                                        ? 'bg-blue-600/20 text-blue-200'
                                        : 'text-slate-300 hover:bg-white/[0.05]'
                                    }`}
                                  >
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="font-medium truncate">{sc.title}</span>
                                      <span className="font-mono-tabular text-[10px] text-slate-500 shrink-0">
                                        {sc.wordCount}w
                                      </span>
                                    </div>
                                    {sc.outlineNotes && (
                                      <p className="text-[10px] text-slate-400 line-clamp-2 mt-0.5">
                                        {sc.outlineNotes}
                                      </p>
                                    )}
                                  </button>
                                </li>
                              ))}
                            </ul>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </>
            )}
          </>
        )}

        {activeTab === 'bible' && (
          <div className="space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-slate-200">
                Story Bible ({cards.length})
              </h3>
              <button
                type="button"
                onClick={() =>
                  onCreateCard(cardFilter === 'all' ? 'character' : cardFilter)
                }
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500"
              >
                <Plus size={12} />
                <span>New Card</span>
              </button>
            </div>

            <div className="relative">
              <Search
                size={13}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500"
              />
              <input
                type="text"
                value={cardSearch}
                onChange={(e) => setCardSearch(e.target.value)}
                placeholder="Search characters, places, lore…"
                className="w-full pl-8 pr-3 py-1.5 rounded-lg text-xs bg-[#111827] text-slate-100 border border-white/[0.08] focus:outline-none focus:border-blue-500"
              />
            </div>

            <div className="flex flex-wrap gap-1 p-0.5 rounded-lg bg-[#090D16] border border-white/[0.06]">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'character', label: 'Characters' },
                  { id: 'setting', label: 'Settings' },
                  { id: 'worldbuilding', label: 'Lore' },
                  { id: 'plot', label: 'Plot' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setCardFilter(f.id)}
                  className={`px-2 py-1 rounded text-[11px] font-medium transition-colors ${
                    cardFilter === f.id
                      ? 'bg-blue-600/30 text-white'
                      : 'text-slate-400 hover:text-slate-100'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {filteredCards.length === 0 ? (
              <div className="py-8 text-center space-y-2 border border-dashed border-white/[0.08] rounded-xl p-4">
                <p className="text-xs text-slate-400">
                  {cards.length === 0
                    ? 'Keep your characters, locations, magic rules, and plot threads handy right beside your draft.'
                    : 'No Story Bible cards match that filter.'}
                </p>
                {cards.length === 0 && (
                  <button
                    type="button"
                    onClick={() => onCreateCard('character')}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium text-blue-300 hover:text-blue-200 bg-blue-600/15 border border-blue-500/30"
                  >
                    <Plus size={12} />
                    <span>Add First Character</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-2">
                {filteredCards.map((card) => {
                  const expanded = expandedCardId === card.id;
                  return (
                    <div
                      key={card.id}
                      className="rounded-lg bg-[#111827] border border-white/[0.08] overflow-hidden"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedCardId(expanded ? null : card.id)
                        }
                        className="w-full px-3 py-2.5 text-left flex items-start justify-between gap-2 hover:bg-white/[0.03]"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-1.5">
                            <CategoryIcon category={card.category} />
                            <span className="text-xs font-semibold text-slate-100 truncate">
                              {card.name}
                            </span>
                          </div>
                          {card.roleOrTagline && (
                            <p className="text-[11px] text-slate-400 truncate">
                              {card.roleOrTagline}
                            </p>
                          )}
                        </div>
                        <span className="text-[10px] text-slate-500 shrink-0 pt-0.5">
                          {CATEGORY_LABELS[card.category]}
                        </span>
                      </button>

                      {expanded && (
                        <div className="px-3 pb-3 pt-1 border-t border-white/[0.06] space-y-2.5">
                          {card.summary && (
                            <p className="text-xs text-slate-200 leading-relaxed">
                              {card.summary}
                            </p>
                          )}
                          {card.details && (
                            <p className="text-[11px] text-slate-400 leading-relaxed whitespace-pre-wrap">
                              {card.details}
                            </p>
                          )}
                          {card.tags.length > 0 && (
                            <p className="text-[11px] text-slate-500">
                              {card.tags.join(' · ')}
                            </p>
                          )}
                          <div className="flex items-center justify-between pt-1">
                            {activeScene ? (
                              <button
                                type="button"
                                onClick={() => toggleLinkedCard(card.id)}
                                className="text-[11px] text-blue-400 hover:text-blue-300 font-medium"
                              >
                                {activeScene.linkedCardIds.includes(card.id)
                                  ? 'Linked to scene ✓'
                                  : '+ Link to current scene'}
                              </button>
                            ) : (
                              <span />
                            )}
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => onEditCard(card)}
                                aria-label={`Edit ${card.name}`}
                                className="p-1 rounded text-slate-400 hover:text-white hover:bg-white/[0.06]"
                              >
                                <Edit3 size={12} />
                              </button>
                              <button
                                type="button"
                                onClick={() => void onDeleteCard(card.id)}
                                aria-label={`Delete ${card.name}`}
                                className="p-1 rounded text-slate-400 hover:text-rose-300 hover:bg-rose-500/10"
                              >
                                <Trash2 size={12} />
                              </button>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {activeTab === 'snapshots' && (
          <div className="space-y-4">
            {activeScene && (
              <form onSubmit={handleAddSnapshot} className="space-y-2">
                <label className="block text-xs font-semibold text-slate-200">
                  Save Revision Checkpoint
                </label>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={snapshotLabel}
                    onChange={(e) => setSnapshotLabel(e.target.value)}
                    placeholder="e.g. Before ending rewrite"
                    className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg text-xs bg-[#111827] text-slate-100 border border-white/[0.08] focus:outline-none focus:border-blue-500"
                  />
                  <button
                    type="submit"
                    disabled={savingSnap}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 disabled:opacity-50 shrink-0"
                  >
                    <Camera size={12} />
                    <span>Save</span>
                  </button>
                </div>
              </form>
            )}

            <div className="flex items-center justify-between text-xs pt-2 border-t border-white/[0.07]">
              <span className="font-semibold text-slate-200">
                Saved Revisions ({visibleSnapshots.length})
              </span>
              <button
                type="button"
                onClick={() => setShowAllProjectSnapshots((v) => !v)}
                className="text-[11px] text-blue-400 hover:text-blue-300"
              >
                {showAllProjectSnapshots ? 'This scene only' : 'All scenes'}
              </button>
            </div>

            {visibleSnapshots.length === 0 ? (
              <div className="py-6 text-center rounded-xl border border-dashed border-white/[0.08] p-4">
                <p className="text-xs text-slate-400">
                  No snapshots saved yet. Save a checkpoint anytime before trying a major rewrite.
                </p>
              </div>
            ) : (
              <div className="space-y-1.5">
                {visibleSnapshots.map((snap) => {
                  const selected = selectedSnapshotId === snap.id;
                  return (
                    <div
                      key={snap.id}
                      className={`rounded-lg border transition-colors ${
                        selected
                          ? 'bg-blue-600/15 border-blue-500/50'
                          : 'bg-[#111827] border-white/[0.08] hover:border-white/[0.15]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedSnapshotId(selected ? null : snap.id)
                        }
                        className="w-full px-3 py-2 text-left space-y-0.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-medium text-slate-100 truncate">
                            {snap.label}
                          </span>
                          <span className="font-mono-tabular text-[11px] text-slate-400 shrink-0">
                            {snap.wordCount}w
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                          <span className="truncate">{snap.sceneTitle}</span>
                          <span aria-hidden="true">·</span>
                          <span className="shrink-0">
                            {new Date(snap.createdAt).toLocaleString(undefined, {
                              month: 'short',
                              day: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </div>
                      </button>

                      {selected && (
                        <div className="px-3 pb-3 pt-2 border-t border-white/[0.08] space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <div className="inline-flex rounded-md bg-[#090D16] border border-white/[0.08] p-0.5">
                              <button
                                type="button"
                                onClick={() => setSnapshotViewMode('diff')}
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] ${
                                  snapshotViewMode === 'diff'
                                    ? 'bg-blue-600/30 text-white'
                                    : 'text-slate-400 hover:text-slate-200'
                                }`}
                              >
                                <Columns2 size={10} />
                                <span>Compare</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setSnapshotViewMode('preview')}
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] ${
                                  snapshotViewMode === 'preview'
                                    ? 'bg-blue-600/30 text-white'
                                    : 'text-slate-400 hover:text-slate-200'
                                }`}
                              >
                                <Eye size={10} />
                                <span>Preview</span>
                              </button>
                            </div>

                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                disabled={restoringId === snap.id}
                                onClick={async () => {
                                  setRestoringId(snap.id);
                                  try {
                                    await onRestoreSnapshot(snap.id);
                                  } finally {
                                    setRestoringId(null);
                                  }
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold text-white bg-blue-600 hover:bg-blue-500 disabled:opacity-50"
                              >
                                <RotateCcw size={10} />
                                <span>
                                  {restoringId === snap.id ? 'Restoring…' : 'Restore'}
                                </span>
                              </button>
                              <button
                                type="button"
                                onClick={() => void onDeleteSnapshot(snap.id)}
                                aria-label="Delete snapshot"
                                className="p-1 rounded text-slate-400 hover:text-rose-300 hover:bg-rose-500/10"
                              >
                                <Trash2 size={12} />
                              </button>
                            </div>
                          </div>

                          <div className="max-h-60 overflow-y-auto rounded-lg bg-[#090D16] border border-white/[0.06] p-2.5 text-[11px] leading-relaxed space-y-1.5">
                            {snapshotViewMode === 'preview' ? (
                              <p className="text-slate-300 whitespace-pre-wrap">
                                {htmlToPlainTextClient(snap.contentHtml) || '(Empty scene)'}
                              </p>
                            ) : activeScene && snap.sceneId === activeScene.id ? (
                              diffItems.length === 0 ? (
                                <p className="text-slate-500">No text differences.</p>
                              ) : (
                                diffItems.map((item, idx) => (
                                  <p
                                    key={idx}
                                    className={
                                      item.kind === 'added'
                                        ? 'text-emerald-300 bg-emerald-500/10 px-1.5 py-0.5 rounded'
                                        : item.kind === 'removed'
                                          ? 'text-rose-300 bg-rose-500/10 px-1.5 py-0.5 rounded line-through opacity-80'
                                          : 'text-slate-400'
                                    }
                                  >
                                    {item.kind === 'added'
                                      ? `+ ${item.text}`
                                      : item.kind === 'removed'
                                        ? `- ${item.text}`
                                        : item.text}
                                  </p>
                                ))
                              )
                            ) : (
                              <div className="space-y-1 text-slate-400">
                                <div className="flex items-center gap-1 text-[10px] text-slate-500">
                                  <FileText size={10} />
                                  <span>Snapshot from another scene:</span>
                                </div>
                                <p className="text-slate-300 whitespace-pre-wrap">
                                  {htmlToPlainTextClient(snap.contentHtml) || '(Empty scene)'}
                                </p>
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}

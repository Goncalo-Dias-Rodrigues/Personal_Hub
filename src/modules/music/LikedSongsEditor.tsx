import {
  ChevronDown,
  ChevronUp,
  GripVertical,
  Star,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import type { DragEvent } from 'react';
import type { MusicLikedSong } from '../../shared/types/index.ts';

interface LikedSongsEditorProps {
  songs: MusicLikedSong[];
  onChange: (updater: (prev: MusicLikedSong[]) => MusicLikedSong[]) => void;
}

function reorderSongs(
  list: MusicLikedSong[],
  fromIdx: number,
  toIdx: number
): MusicLikedSong[] {
  if (
    fromIdx === toIdx ||
    fromIdx < 0 ||
    toIdx < 0 ||
    fromIdx >= list.length ||
    toIdx >= list.length
  ) {
    return list;
  }
  const next = [...list];
  const [moved] = next.splice(fromIdx, 1);
  next.splice(toIdx, 0, moved);
  return next;
}

export function LikedSongsEditor({ songs, onChange }: LikedSongsEditorProps) {
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [dragOverIdx, setDragOverIdx] = useState<number | null>(null);
  const [armDragIdx, setArmDragIdx] = useState<number | null>(null);

  if (songs.length === 0) return null;

  const canReorder = songs.length > 1;

  function moveSong(fromIdx: number, toIdx: number) {
    onChange((prev) => reorderSongs(prev, fromIdx, toIdx));
  }

  function handleDragStart(e: DragEvent<HTMLLIElement>, idx: number) {
    if (!canReorder) return;
    setDragIdx(idx);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', String(idx));
  }

  function handleDragOver(e: DragEvent<HTMLLIElement>, idx: number) {
    if (dragIdx === null) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverIdx !== idx) {
      setDragOverIdx(idx);
    }
  }

  function handleDrop(e: DragEvent<HTMLLIElement>, targetIdx: number) {
    e.preventDefault();
    const rawFrom = e.dataTransfer.getData('text/plain');
    const parsedFrom = rawFrom !== '' ? Number(rawFrom) : dragIdx;
    if (
      parsedFrom !== null &&
      Number.isInteger(parsedFrom) &&
      parsedFrom !== targetIdx
    ) {
      moveSong(parsedFrom, targetIdx);
    }
    setDragIdx(null);
    setDragOverIdx(null);
    setArmDragIdx(null);
  }

  function handleDragEnd() {
    setDragIdx(null);
    setDragOverIdx(null);
    setArmDragIdx(null);
  }

  return (
    <ul className="space-y-1.5">
      {songs.map((song, idx) => {
        const isDragging = dragIdx === idx;
        const isDropTarget = dragOverIdx === idx && dragIdx !== null && dragIdx !== idx;

        return (
          <li
            key={idx}
            draggable={canReorder && armDragIdx === idx}
            onDragStart={(e) => handleDragStart(e, idx)}
            onDragOver={(e) => handleDragOver(e, idx)}
            onDragLeave={() => {
              if (dragOverIdx === idx) setDragOverIdx(null);
            }}
            onDrop={(e) => handleDrop(e, idx)}
            onDragEnd={handleDragEnd}
            className={`flex items-center gap-1.5 rounded-md transition-opacity ${
              isDragging ? 'opacity-40' : 'opacity-100'
            } ${
              isDropTarget
                ? 'ring-1 ring-blue-400/80 bg-blue-500/10'
                : ''
            }`}
          >
            {canReorder && (
              <button
                type="button"
                aria-label={`Drag to reorder ${song.title || `track ${idx + 1}`}`}
                title="Drag to reorder"
                onMouseDown={() => setArmDragIdx(idx)}
                onMouseUp={() => setArmDragIdx(null)}
                onMouseLeave={() => {
                  if (dragIdx === null) setArmDragIdx(null);
                }}
                className="h-8 w-5 flex items-center justify-center text-slate-600 hover:text-slate-300 cursor-grab active:cursor-grabbing shrink-0"
              >
                <GripVertical size={13} />
              </button>
            )}

            <span className="font-mono-tabular text-[11px] text-slate-500 w-5 text-right shrink-0">
              {idx + 1}.
            </span>

            <button
              type="button"
              onClick={() =>
                onChange((prev) =>
                  prev.map((s, i) =>
                    i === idx ? { ...s, starred: !s.starred } : s
                  )
                )
              }
              aria-label={
                song.starred
                  ? `Unstar ${song.title}`
                  : `Star ${song.title} as favourite`
              }
              title="Star as favourite song"
              className={`h-8 w-8 rounded-md border flex items-center justify-center transition-colors shrink-0 ${
                song.starred
                  ? 'bg-amber-500/20 border-amber-400/40 text-amber-300'
                  : 'bg-[#111827] border-white/[0.08] text-slate-500 hover:text-amber-300'
              }`}
            >
              <Star
                size={13}
                fill={song.starred ? 'currentColor' : 'none'}
              />
            </button>

            <input
              type="text"
              value={song.title}
              onChange={(e) =>
                onChange((prev) =>
                  prev.map((s, i) =>
                    i === idx ? { ...s, title: e.target.value } : s
                  )
                )
              }
              className="flex-1 min-w-0 h-8 px-2.5 rounded-md bg-[#111827] border border-white/[0.08] text-xs text-slate-100 focus:outline-none focus:border-blue-500"
            />

            {canReorder && (
              <div className="flex items-center gap-0.5 shrink-0">
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => moveSong(idx, idx - 1)}
                  aria-label={`Move ${song.title || `track ${idx + 1}`} up`}
                  title="Move up"
                  className="h-8 w-6 rounded-md flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/[0.06] disabled:opacity-25 disabled:pointer-events-none transition-colors"
                >
                  <ChevronUp size={13} />
                </button>
                <button
                  type="button"
                  disabled={idx === songs.length - 1}
                  onClick={() => moveSong(idx, idx + 1)}
                  aria-label={`Move ${song.title || `track ${idx + 1}`} down`}
                  title="Move down"
                  className="h-8 w-6 rounded-md flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/[0.06] disabled:opacity-25 disabled:pointer-events-none transition-colors"
                >
                  <ChevronDown size={13} />
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() =>
                onChange((prev) =>
                  prev.map((s, i) =>
                    i === idx ? { ...s, wikilink: !s.wikilink } : s
                  )
                )
              }
              title="Toggle [[wikilink]] brackets for this song"
              className={`h-8 px-2 rounded-md border font-mono-tabular text-[11px] transition-colors shrink-0 ${
                song.wikilink
                  ? 'bg-blue-500/20 border-blue-400/40 text-blue-200'
                  : 'bg-[#111827] border-white/[0.08] text-slate-400 hover:text-slate-200'
              }`}
            >
              [[ ]]
            </button>

            <button
              type="button"
              onClick={() =>
                onChange((prev) => prev.filter((_, i) => i !== idx))
              }
              aria-label="Remove song"
              className="p-1.5 text-slate-500 hover:text-rose-300 shrink-0"
            >
              <Trash2 size={13} />
            </button>
          </li>
        );
      })}
    </ul>
  );
}

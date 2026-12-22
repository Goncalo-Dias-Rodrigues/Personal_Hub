import { Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { useCalendar } from '../../context/CalendarContext.tsx';
import type { CalendarCategory, CategoryColorKey } from '../../shared/types/index.ts';
import { CATEGORY_COLOR_LIST } from '../../shared/utils/categoryColors.ts';

interface CategoryModalProps {
  open: boolean;
  editingCategory?: CalendarCategory;
  onClose: () => void;
}

export function CategoryModal({
  open,
  editingCategory,
  onClose,
}: CategoryModalProps) {
  const { categories, createCategory, updateCategory, deleteCategory } =
    useCalendar();
  const [name, setName] = useState('');
  const [colorKey, setColorKey] = useState<CategoryColorKey>('cobalt');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (editingCategory) {
      setName(editingCategory.name);
      setColorKey(editingCategory.colorKey);
    } else {
      setName('');
      setColorKey('cobalt');
    }
  }, [open, editingCategory]);

  if (!open) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Category name is required.');
      return;
    }
    setSaving(true);
    try {
      if (editingCategory) {
        await updateCategory(editingCategory.id, { name: trimmed, colorKey });
      } else {
        await createCategory(trimmed, colorKey);
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save category');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!editingCategory) return;
    setSaving(true);
    try {
      await deleteCategory(editingCategory.id);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete category');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-[2px] p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="category-modal-heading"
    >
      <div className="w-full max-w-sm rounded-xl bg-[#111827] border border-white/[0.12] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.08]">
          <h2
            id="category-modal-heading"
            className="font-display text-base font-semibold text-slate-50"
          >
            {editingCategory ? 'Edit Category' : 'New Category'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-white/[0.08]"
          >
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {error && (
            <div className="px-3 py-2 rounded-lg bg-rose-500/15 border border-rose-400/40 text-xs text-rose-200">
              {error}
            </div>
          )}

          <div>
            <label
              htmlFor="category-name-input"
              className="block text-xs font-medium text-slate-300 mb-1.5"
            >
              Name
            </label>
            <input
              id="category-name-input"
              type="text"
              autoFocus
              maxLength={48}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Client Work, Study, Gym"
              className="w-full h-10 px-3 rounded-lg bg-[#0B101B] border border-white/[0.1] text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <span className="block text-xs font-medium text-slate-300 mb-2">
              Color
            </span>
            <div className="grid grid-cols-3 gap-2">
              {CATEGORY_COLOR_LIST.map((item) => {
                const selected = colorKey === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setColorKey(item.key)}
                    className={`flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs border transition-colors ${
                      selected
                        ? `${item.blockClass} ${item.titleClass}`
                        : 'bg-[#0B101B] border-white/[0.08] text-slate-300 hover:border-white/20'
                    }`}
                  >
                    <span
                      className={`w-2.5 h-2.5 rounded-full shrink-0 ${item.swatchClass}`}
                    />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-white/[0.08]">
            {editingCategory && categories.length > 1 ? (
              <button
                type="button"
                disabled={saving}
                onClick={handleDelete}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium text-rose-300 hover:bg-rose-500/15 transition-colors"
              >
                <Trash2 size={13} />
                <span>Delete</span>
              </button>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-2 rounded-lg text-xs font-medium text-slate-300 hover:text-white hover:bg-white/[0.06]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-lg text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 disabled:opacity-60"
              >
                {saving ? 'Saving...' : 'Save'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

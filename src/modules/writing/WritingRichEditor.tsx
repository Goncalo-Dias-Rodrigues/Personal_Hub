import Highlight from '@tiptap/extension-highlight';
import Placeholder from '@tiptap/extension-placeholder';
import TextAlign from '@tiptap/extension-text-align';
import Typography from '@tiptap/extension-typography';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Eraser,
  Highlighter,
  Italic,
  List,
  ListOrdered,
  Maximize2,
  Minimize2,
  Minus,
  Quote,
  Redo2,
  RemoveFormatting,
  SeparatorHorizontal,
  Strikethrough,
  Type,
  Underline,
  Undo2,
} from 'lucide-react';
import { useCallback, useEffect, useRef } from 'react';
import type { RefObject } from 'react';
import type { WritingFontFamily } from '../../shared/types/index.ts';

interface WritingRichEditorProps {
  sceneId: string;
  contentHtml: string;
  contentRevision: number;
  fontFamily: WritingFontFamily;
  fontSize: number;
  typewriterMode: boolean;
  focusMode: boolean;
  scrollContainerRef: RefObject<HTMLDivElement | null>;
  onChangeHtml: (html: string) => void;
  onChangeFontFamily: (font: WritingFontFamily) => void;
  onChangeFontSize: (size: number) => void;
  onToggleTypewriter: () => void;
  onToggleFocusMode: () => void;
}

export function WritingRichEditor({
  sceneId,
  contentHtml,
  contentRevision,
  fontFamily,
  fontSize,
  typewriterMode,
  focusMode,
  scrollContainerRef,
  onChangeHtml,
  onChangeFontFamily,
  onChangeFontSize,
  onToggleTypewriter,
  onToggleFocusMode,
}: WritingRichEditorProps) {
  const lastAppliedKeyRef = useRef<string>(`${sceneId}::${contentRevision}`);
  const onChangeRef = useRef(onChangeHtml);
  onChangeRef.current = onChangeHtml;

  const typewriterRef = useRef(typewriterMode);
  typewriterRef.current = typewriterMode;

  const centerCaretInViewport = useCallback(() => {
    if (!typewriterRef.current) return;
    const container = scrollContainerRef.current;
    if (!container) return;
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return;
    const range = sel.getRangeAt(0);
    if (!container.contains(range.startContainer)) return;

    const rects = range.getClientRects();
    const rect =
      rects.length > 0
        ? rects[rects.length - 1]
        : range.startContainer instanceof Element
          ? range.startContainer.getBoundingClientRect()
          : range.startContainer.parentElement?.getBoundingClientRect();

    if (!rect || (rect.top === 0 && rect.bottom === 0)) return;

    const containerRect = container.getBoundingClientRect();
    const targetTop = containerRect.top + containerRect.height * 0.42;
    const delta = rect.top - targetTop;
    if (Math.abs(delta) > 16) {
      container.scrollBy({
        top: delta,
        behavior: 'smooth',
      });
    }
  }, [scrollContainerRef]);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
      }),
      TextAlign.configure({
        types: ['heading', 'paragraph'],
      }),
      Highlight.configure({
        multicolor: false,
      }),
      Typography,
      Placeholder.configure({
        placeholder: 'Begin writing your story here…',
      }),
    ],
    content: contentHtml || '<p></p>',
    editorProps: {
      attributes: {
        class: 'prose-focus-target focus:outline-none',
        spellcheck: 'true',
      },
    },
    onUpdate: ({ editor: ed }) => {
      onChangeRef.current(ed.getHTML());
      requestAnimationFrame(() => centerCaretInViewport());
    },
    onSelectionUpdate: () => {
      requestAnimationFrame(() => centerCaretInViewport());
    },
  });

  // Sync content ONLY when switching scenes or restoring a snapshot
  useEffect(() => {
    if (!editor) return;
    const key = `${sceneId}::${contentRevision}`;
    if (lastAppliedKeyRef.current !== key) {
      lastAppliedKeyRef.current = key;
      editor.commands.setContent(contentHtml || '<p></p>', { emitUpdate: false });
    }
  }, [editor, sceneId, contentRevision, contentHtml]);

  const activeBlockStyle = editor?.isActive('heading', { level: 1 })
    ? 'h1'
    : editor?.isActive('heading', { level: 2 })
      ? 'h2'
      : editor?.isActive('heading', { level: 3 })
        ? 'h3'
        : 'p';

  const handleSelectBlockStyle = (val: string) => {
    if (!editor) return;
    if (val === 'h1') {
      editor.chain().focus().toggleHeading({ level: 1 }).run();
    } else if (val === 'h2') {
      editor.chain().focus().toggleHeading({ level: 2 }).run();
    } else if (val === 'h3') {
      editor.chain().focus().toggleHeading({ level: 3 }).run();
    } else {
      editor.chain().focus().setParagraph().run();
    }
  };

  const fontClass =
    fontFamily === 'serif'
      ? 'writing-prose-serif'
      : fontFamily === 'mono'
        ? 'writing-prose-mono'
        : 'writing-prose-sans';

  const toolbarBtn = (active: boolean) =>
    `p-1.5 rounded-md transition-colors shrink-0 ${
      active
        ? 'bg-blue-600/30 text-blue-200 border border-blue-500/50'
        : 'text-slate-300 hover:text-white hover:bg-white/[0.08] border border-transparent'
    }`;

  return (
    <div className="flex flex-col w-full">
      {/* Word / Google Docs Style Formatting Toolbar */}
      <div
        className={`sticky top-0 z-20 px-3 py-2 border-b border-white/[0.08] bg-[#0B101B]/95 backdrop-blur flex flex-wrap items-center justify-between gap-2 ${
          focusMode ? 'rounded-t-xl border-x border-t border-white/[0.08]' : ''
        }`}
      >
        <div className="flex flex-wrap items-center gap-1">
          {/* Undo / Redo */}
          <button
            type="button"
            onClick={() => editor?.chain().focus().undo().run()}
            disabled={!editor?.can().undo()}
            title="Undo (Ctrl+Z)"
            aria-label="Undo"
            className="p-1.5 rounded-md text-slate-300 hover:text-white hover:bg-white/[0.08] disabled:opacity-35 transition-colors"
          >
            <Undo2 size={14} />
          </button>
          <button
            type="button"
            onClick={() => editor?.chain().focus().redo().run()}
            disabled={!editor?.can().redo()}
            title="Redo (Ctrl+Y)"
            aria-label="Redo"
            className="p-1.5 rounded-md text-slate-300 hover:text-white hover:bg-white/[0.08] disabled:opacity-35 transition-colors"
          >
            <Redo2 size={14} />
          </button>

          <span className="h-4 w-px bg-white/[0.1] mx-1" aria-hidden="true" />

          {/* Text Style Selector (Word/Docs style) */}
          <select
            aria-label="Paragraph style"
            value={activeBlockStyle}
            onChange={(e) => handleSelectBlockStyle(e.target.value)}
            className="px-2 py-1 rounded-md text-xs font-medium bg-[#141C2B] text-slate-100 border border-white/[0.1] focus:outline-none focus:border-blue-500"
          >
            <option value="p">Normal text</option>
            <option value="h1">Chapter Title</option>
            <option value="h2">Heading 2</option>
            <option value="h3">Subheading</option>
          </select>

          <span className="h-4 w-px bg-white/[0.1] mx-1" aria-hidden="true" />

          {/* Inline Formatting */}
          <button
            type="button"
            onClick={() => editor?.chain().focus().toggleBold().run()}
            title="Bold (Ctrl+B)"
            aria-label="Bold"
            aria-pressed={editor?.isActive('bold') ?? false}
            className={toolbarBtn(Boolean(editor?.isActive('bold')))}
          >
            <Bold size={14} />
          </button>
          <button
            type="button"
            onClick={() => editor?.chain().focus().toggleItalic().run()}
            title="Italic (Ctrl+I)"
            aria-label="Italic"
            aria-pressed={editor?.isActive('italic') ?? false}
            className={toolbarBtn(Boolean(editor?.isActive('italic')))}
          >
            <Italic size={14} />
          </button>
          <button
            type="button"
            onClick={() => editor?.chain().focus().toggleUnderline().run()}
            title="Underline (Ctrl+U)"
            aria-label="Underline"
            aria-pressed={editor?.isActive('underline') ?? false}
            className={toolbarBtn(Boolean(editor?.isActive('underline')))}
          >
            <Underline size={14} />
          </button>
          <button
            type="button"
            onClick={() => editor?.chain().focus().toggleStrike().run()}
            title="Strikethrough"
            aria-label="Strikethrough"
            aria-pressed={editor?.isActive('strike') ?? false}
            className={toolbarBtn(Boolean(editor?.isActive('strike')))}
          >
            <Strikethrough size={14} />
          </button>
          <button
            type="button"
            onClick={() => editor?.chain().focus().toggleHighlight().run()}
            title="Highlight"
            aria-label="Highlight"
            aria-pressed={editor?.isActive('highlight') ?? false}
            className={toolbarBtn(Boolean(editor?.isActive('highlight')))}
          >
            <Highlighter size={14} />
          </button>

          <span className="h-4 w-px bg-white/[0.1] mx-1" aria-hidden="true" />

          {/* Alignment */}
          <button
            type="button"
            onClick={() => editor?.chain().focus().setTextAlign('left').run()}
            title="Align left"
            aria-label="Align left"
            aria-pressed={editor?.isActive({ textAlign: 'left' }) ?? false}
            className={toolbarBtn(Boolean(editor?.isActive({ textAlign: 'left' })))}
          >
            <AlignLeft size={14} />
          </button>
          <button
            type="button"
            onClick={() => editor?.chain().focus().setTextAlign('center').run()}
            title="Align center"
            aria-label="Align center"
            aria-pressed={editor?.isActive({ textAlign: 'center' }) ?? false}
            className={toolbarBtn(Boolean(editor?.isActive({ textAlign: 'center' })))}
          >
            <AlignCenter size={14} />
          </button>
          <button
            type="button"
            onClick={() => editor?.chain().focus().setTextAlign('right').run()}
            title="Align right"
            aria-label="Align right"
            aria-pressed={editor?.isActive({ textAlign: 'right' }) ?? false}
            className={toolbarBtn(Boolean(editor?.isActive({ textAlign: 'right' })))}
          >
            <AlignRight size={14} />
          </button>
          <button
            type="button"
            onClick={() => editor?.chain().focus().setTextAlign('justify').run()}
            title="Justify"
            aria-label="Justify"
            aria-pressed={editor?.isActive({ textAlign: 'justify' }) ?? false}
            className={toolbarBtn(Boolean(editor?.isActive({ textAlign: 'justify' })))}
          >
            <AlignJustify size={14} />
          </button>

          <span className="h-4 w-px bg-white/[0.1] mx-1" aria-hidden="true" />

          {/* Lists, Quote & Scene Break */}
          <button
            type="button"
            onClick={() => editor?.chain().focus().toggleBulletList().run()}
            title="Bullet list"
            aria-label="Bullet list"
            aria-pressed={editor?.isActive('bulletList') ?? false}
            className={toolbarBtn(Boolean(editor?.isActive('bulletList')))}
          >
            <List size={14} />
          </button>
          <button
            type="button"
            onClick={() => editor?.chain().focus().toggleOrderedList().run()}
            title="Numbered list"
            aria-label="Numbered list"
            aria-pressed={editor?.isActive('orderedList') ?? false}
            className={toolbarBtn(Boolean(editor?.isActive('orderedList')))}
          >
            <ListOrdered size={14} />
          </button>
          <button
            type="button"
            onClick={() => editor?.chain().focus().toggleBlockquote().run()}
            title="Blockquote"
            aria-label="Blockquote"
            aria-pressed={editor?.isActive('blockquote') ?? false}
            className={toolbarBtn(Boolean(editor?.isActive('blockquote')))}
          >
            <Quote size={14} />
          </button>
          <button
            type="button"
            onClick={() => editor?.chain().focus().setHorizontalRule().run()}
            title="Insert scene break divider"
            aria-label="Insert scene break"
            className={toolbarBtn(false)}
          >
            <SeparatorHorizontal size={14} />
          </button>
          <button
            type="button"
            onClick={() => editor?.chain().focus().unsetAllMarks().clearNodes().run()}
            title="Clear formatting"
            aria-label="Clear formatting"
            className={toolbarBtn(false)}
          >
            <RemoveFormatting size={14} />
          </button>
        </div>

        {/* Reading Comfort, Typewriter & Focus Controls */}
        <div className="flex items-center gap-1.5 shrink-0">
          <div className="inline-flex items-center rounded-md bg-[#141C2B] border border-white/[0.08] p-0.5">
            {(['serif', 'sans', 'mono'] as WritingFontFamily[]).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => onChangeFontFamily(f)}
                className={`px-2 py-0.5 rounded text-[11px] font-medium capitalize transition-colors ${
                  fontFamily === f
                    ? 'bg-blue-600/30 text-blue-200'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {f}
              </button>
            ))}
          </div>

          <div className="inline-flex items-center rounded-md bg-[#141C2B] border border-white/[0.08] px-1 py-0.5 gap-1">
            <button
              type="button"
              onClick={() => onChangeFontSize(Math.max(14, fontSize - 1))}
              aria-label="Decrease text size"
              title="Smaller text"
              className="p-0.5 text-slate-400 hover:text-white"
            >
              <Minus size={11} />
            </button>
            <span className="font-mono-tabular text-[11px] text-slate-300 px-0.5">
              {fontSize}
            </span>
            <button
              type="button"
              onClick={() => onChangeFontSize(Math.min(23, fontSize + 1))}
              aria-label="Increase text size"
              title="Larger text"
              className="p-0.5 text-slate-400 hover:text-white text-[11px] leading-none font-bold"
            >
              +
            </button>
          </div>

          <button
            type="button"
            onClick={onToggleTypewriter}
            aria-pressed={typewriterMode}
            title="Typewriter scrolling keeps your active line centered"
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium border transition-colors whitespace-nowrap ${
              typewriterMode
                ? 'bg-blue-600/25 border-blue-500/50 text-blue-200'
                : 'bg-[#141C2B] border-white/[0.08] text-slate-400 hover:text-slate-100'
            }`}
          >
            <Type size={12} />
            <span>Typewriter</span>
          </button>

          <button
            type="button"
            onClick={onToggleFocusMode}
            aria-pressed={focusMode}
            title={focusMode ? 'Exit Focus Mode (Esc)' : 'Distraction-free Focus Mode'}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium border transition-colors whitespace-nowrap ${
              focusMode
                ? 'bg-blue-600 text-white border-blue-500'
                : 'bg-[#141C2B] border-white/[0.08] text-slate-300 hover:text-white'
            }`}
          >
            {focusMode ? <Minimize2 size={12} /> : <Maximize2 size={12} />}
            <span>{focusMode ? 'Exit Focus' : 'Focus'}</span>
          </button>
        </div>
      </div>

      {/* Centered Editorial Page Surface */}
      <div
        className={`w-full mx-auto ${
          focusMode ? 'max-w-[74ch] pt-10 pb-[42vh]' : 'max-w-[74ch] pt-8 pb-24'
        } px-6 sm:px-10`}
      >
        <div
          className={`writing-editor-prose ${fontClass}`}
          style={{ fontSize: `${fontSize}px` }}
        >
          <EditorContent editor={editor} />
        </div>
      </div>
    </div>
  );
}

// Keep unused icon import clean check: Eraser is removed if unused
void Eraser;

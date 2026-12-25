import { useLayoutEffect, useRef, type FormEvent } from 'react';
import { clearSelection, commit, setFocusedId, useEditor } from '../model/store';
import { createBlock, w } from '../model/tree';
import { onTextKeyDown } from '../keyboard/textKeys';
import { focusEditableAt, getSelectionOffsets, selectRange } from '../inline/caret';
import { htmlToText, normalizeEmpty, sanitizeInline, textToHtml } from '../inline/sanitize';
import { deleteTextRange } from '../inline/splitHtml';
import { matchShortcut } from '../markdownShortcuts';
import { filterCommands } from '../commands';
import { insertFragment, insertBlockAfter, setHtml } from '../ops';
import { fragmentFromHtml, fragmentFromText, readFragment, readInline } from '../clipboard';
import { contentOf, getSpec, hasBlock } from '../blocks/registry';
import { closeTrigger, updateTrigger } from '../triggers';
import { notifyLinkInserted, runTransfer } from '../plugins';

interface Props {
  id: string;
  html: string;
  className?: string;
  placeholder?: string;
  /** Show the placeholder even when not focused (headings, list items). */
  alwaysPlaceholder?: boolean;
  plain?: boolean;
}

const SLASH_CHARS = new Set(['/', '、']);

/** `pasteInto` is running: the text it inserts is not the keyboard's. */
let pasting = false;

/**
 * Whether an input event put a whole link in at the caret, as a keyboard's clipboard does,
 * rather than finishing one typed key by key or repeating what a composition already put there.
 */
export function isInsertedLink(before: string, data: string | null, caret: number): data is string {
  if (!data || !/^\s*https?:\/\/\S+\s*$/i.test(data)) return false;
  const start = caret - data.length;
  return !before.startsWith(data.slice(0, -1), start);
}

/** Once the keyboard is done with the text and it is rendered, let plugins act on the link. */
function announceLink(el: HTMLElement, id: string, link: string, composing: boolean) {
  const notify = () => setTimeout(() => notifyLinkInserted(link, id));
  if (composing) el.addEventListener('compositionend', notify, { once: true });
  else notify();
}

function handleInput(el: HTMLElement, id: string, { data = null, isComposing }: InputEvent) {
  const html = normalizeEmpty(el.innerHTML);
  if (!html && el.innerHTML) el.innerHTML = '';
  el.dataset.empty = String(!el.textContent);
  const st = useEditor.getState();
  const block = st.doc.blocks[id];
  if (!block) return;
  const caret = getSelectionOffsets(el)?.start ?? 0;
  const text = el.textContent ?? '';

  if (block.type === 'paragraph') {
    const m = matchShortcut(text, caret);
    if (m) {
      const rest = deleteTextRange(html, 0, m.length);
      commit((d) => {
        const x = w(d, id);
        x.type = m.type;
        x.html = contentOf(m.type) === 'none' ? '' : rest;
        Object.assign(x.props, getSpec(m.type)?.props, m.props);
      }, { focus: { id, at: 'start' } });
      useEditor.setState({ slash: null });
      if (getSpec(m.type)?.trailingParagraph) insertBlockAfter(id);
      return;
    }
  }

  setHtml(id, html);
  if (contentOf(block.type) === 'rich') {
    updateTrigger(id, data, text, caret);
    if (!pasting && isInsertedLink(htmlToText(block.html), data, caret)) announceLink(el, id, data.trim(), isComposing);
  }

  const slash = st.slash;
  if (data && SLASH_CHARS.has(data) && contentOf(block.type) !== 'plain') {
    const before = text[caret - 2];
    if (caret === 1 || before === ' ' || before === ' ') {
      useEditor.setState({ slash: { blockId: id, from: caret - 1, query: '', index: 0 } });
      return;
    }
  }
  if (slash && slash.blockId === id) {
    if (caret <= slash.from || !SLASH_CHARS.has(text[slash.from])) {
      useEditor.setState({ slash: null });
      return;
    }
    const query = text.slice(slash.from + 1, caret);
    const tooFar = /\s\s/.test(query) || (!filterCommands(query).length && /\s$/.test(query));
    useEditor.setState({ slash: tooFar ? null : { ...slash, query, index: 0 } });
  }
}

function readImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = reject;
    r.readAsDataURL(file);
  });
}

/** Paste into the block being edited, at the caret (`el` is its focused text). */
export function pasteInto(el: HTMLElement, id: string, plain: boolean, cd: DataTransfer) {
  pasting = true;
  try {
    paste(el, id, plain, cd);
  } finally {
    pasting = false;
  }
}

function paste(el: HTMLElement, id: string, plain: boolean, cd: DataTransfer) {
  const frag = readFragment(cd);
  if (frag && !plain) {
    insertFragment(id, frag);
    return;
  }
  if (runTransfer('onPaste', cd, { blockId: id, plain })) return;
  const image = Array.from(cd.files).find((f) => f.type.startsWith('image/'));
  if (image && !plain && hasBlock('image')) {
    void readImage(image).then((src) => {
      const img = createBlock('image', '', { src, width: 100 });
      insertFragment(id, { blocks: { [img.id]: img }, rootIds: [img.id] });
    });
    return;
  }
  const text = cd.getData('text/plain');
  if (plain) {
    // insertText would wrap each line in a <div>.
    if (/[\r\n]/.test(text)) document.execCommand('insertHTML', false, textToHtml(text.replace(/\r\n?/g, '\n')));
    else document.execCommand('insertText', false, text);
    return;
  }
  const sel = window.getSelection();
  if (sel && !sel.isCollapsed && /^https?:\/\/\S+$/.test(text.trim())) {
    document.execCommand('createLink', false, text.trim());
    return;
  }
  const inline = readInline(cd);
  if (inline !== null) {
    document.execCommand('insertHTML', false, inline);
    return;
  }
  const html = cd.getData('text/html');
  const multi = html ? fragmentFromHtml(html) : null;
  if (multi) {
    insertFragment(id, multi);
    return;
  }
  if (text.includes('\n')) {
    const f = fragmentFromText(text);
    if (f.rootIds.length > 1) {
      insertFragment(id, f);
      return;
    }
  }
  if (html) document.execCommand('insertHTML', false, sanitizeInline(html));
  else document.execCommand('insertText', false, text);
  el.dispatchEvent(new Event('input', { bubbles: true }));
}

/**
 * Uncontrolled contentEditable. The DOM is the source of truth while typing;
 * the store is written on input and only pushed back into the DOM when it
 * changes from elsewhere (undo, merge, turn-into…), so the caret never jumps.
 */
export function EditableText({ id, html, className = '', placeholder, alwaysPlaceholder, plain }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const editable = useEditor((s) => !s.touchText || s.focusedId === id);

  useLayoutEffect(() => {
    const el = ref.current!;
    if (normalizeEmpty(el.innerHTML) !== html) {
      // Keep the caret where it was when the text changes underneath it (e.g. a collaborator's edit).
      const caret = document.activeElement === el ? getSelectionOffsets(el) : null;
      el.innerHTML = html;
      if (caret) {
        const len = el.textContent?.length ?? 0;
        selectRange(el, Math.min(caret.start, len), Math.min(caret.end, len));
      }
    }
    el.dataset.empty = String(!el.textContent);
  }, [html]);

  return (
    <div
      ref={ref}
      className={`editable ${alwaysPlaceholder ? 'always-ph' : ''} ${className}`}
      contentEditable={editable}
      suppressContentEditableWarning
      spellCheck
      data-editable-id={id}
      data-placeholder={placeholder}
      onInput={(e: FormEvent<HTMLDivElement>) =>
        handleInput(e.currentTarget, id, e.nativeEvent as InputEvent)
      }
      onKeyDown={(e) => onTextKeyDown(e, id)}
      onPaste={(e) => {
        e.preventDefault();
        pasteInto(e.currentTarget, id, !!plain, e.clipboardData);
      }}
      onFocus={() => {
        clearSelection();
        setFocusedId(id);
      }}
      onBlur={() => {
        setFocusedId(null);
        closeTrigger();
        const s = useEditor.getState().slash;
        if (s?.blockId === id) useEditor.setState({ slash: null });
      }}
      onClick={(e) => {
        const a = (e.target as HTMLElement).closest('a');
        if (a && (e.ctrlKey || e.metaKey)) {
          e.preventDefault();
          window.open(a.href, '_blank', 'noopener');
          return;
        }
        const el = e.currentTarget;
        if (el.isContentEditable) return;
        // Touch, block not being edited: a tap starts editing at that spot (a link in
        // plain text would otherwise navigate); a long-press selection is left alone.
        e.preventDefault();
        const sel = window.getSelection();
        if (sel && !sel.isCollapsed) return;
        focusEditableAt(el, e.clientX, e.clientY);
      }}
      onDrop={(e) => {
        // Never let the browser insert raw dropped HTML; plugins may upload dropped files.
        e.preventDefault();
        runTransfer('onDrop', e.dataTransfer, { blockId: id, plain: !!plain });
      }}
    />
  );
}

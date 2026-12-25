import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { commit, redo, selectBlocks, undo, useEditor, type SlashState } from '../model/store';
import { w } from '../model/tree';
import { applySlash, filterCommands } from '../commands';
import { indentBlocks, outdentBlocks } from '../ops';
import { focusEditable, getSelectionOffsets, selectRange } from '../inline/caret';
import { deleteTextRange } from '../inline/splitHtml';
import { contentOf } from '../blocks/registry';
import { readClipboard } from '../clipboard';
import { msg } from '../messages';
import { pasteInto } from './EditableText';
import { Icon, TypeGlyph, type IconName } from './icons';
import { anchorRect } from './SlashMenu';

function focusedEditable(): HTMLElement | null {
  return (document.activeElement as HTMLElement | null)?.closest?.('[data-editable-id]') ?? null;
}

/** The slash menu on touch: matching block types in one sideways-scrolling row; a tap inserts. */
function BlockStrip({ slash }: { slash: SlashState }) {
  const ref = useRef<HTMLDivElement>(null);
  const items = filterCommands(slash.query);

  useLayoutEffect(() => {
    // The row has just appeared: keep the line being typed on clear of it.
    const top = ref.current!.getBoundingClientRect().top;
    const line = anchorRect(slash.blockId, slash.from);
    if (line && line.bottom > top) focusedEditable()?.scrollIntoView({ block: 'nearest' });
  }, [slash.blockId, slash.from]);

  useLayoutEffect(() => {
    if (slash.index === 0) ref.current!.scrollLeft = 0;
    else ref.current!.querySelector('.active')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [slash.index, slash.query]);

  return (
    <div className="block-strip" role="listbox" aria-label={msg().blockTypes} ref={ref}>
      {items.length === 0 && <div className="strip-empty">{msg().noResults}</div>}
      {items.map((c, i) => (
        <Fragment key={c.key}>
          {i > 0 && items[i - 1].group !== c.group && <span className="strip-divider" aria-hidden="true" />}
          <button
            type="button"
            role="option"
            aria-selected={i === slash.index}
            className={i === slash.index ? 'active' : ''}
            onClick={() => applySlash(c)}
          >
            <TypeGlyph icon={c.icon} />
            {c.label}
          </button>
        </Fragment>
      ))}
    </div>
  );
}

/** Close the row and take back the "/query" typed for it. */
function cancelSlash({ blockId, from, query }: SlashState) {
  useEditor.setState({ slash: null });
  commit((d) => {
    const b = w(d, blockId);
    b.html = deleteTextRange(b.html, from, from + 1 + query.length);
  }, { focus: { id: blockId, at: from } });
}

/** Browsers offer clipboard reading only on HTTPS and localhost. */
const canPaste = () => !!navigator.clipboard?.read;

/** Paste at the caret, like the system's own Paste. False when the browser blocks reading. */
async function pasteFromClipboard(id: string): Promise<boolean> {
  const before = focusedEditable();
  const caret = before && getSelectionOffsets(before);
  let data: DataTransfer;
  try {
    data = await readClipboard();
  } catch (err) {
    console.warn('[editor] Clipboard not read', err);
    // Dismissing the browser's prompt also lands here; only a standing block needs a message.
    const permission = await navigator.permissions
      ?.query({ name: 'clipboard-read' as PermissionName })
      .catch(() => null);
    return permission?.state !== 'denied';
  }
  if (!data.types.length) return true;
  const block = useEditor.getState().doc.blocks[id];
  const el = document.querySelector<HTMLElement>(`[data-editable-id="${id}"]`);
  if (!block || !el) return true;
  if (document.activeElement !== el) {
    // The browser's prompt took the focus.
    focusEditable(el);
    if (caret) selectRange(el, caret.start, caret.end);
  }
  pasteInto(el, id, contentOf(block.type) === 'plain', data);
  return true;
}

/** Keyboard accessory bar for touch devices, pinned above the on-screen keyboard. */
export function MobileToolbar() {
  const focusedId = useEditor((s) => s.focusedId);
  const slash = useEditor((s) => s.slash);
  const [bottom, setBottom] = useState(0);
  const [pasteBlocked, setPasteBlocked] = useState(false);

  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const place = () => setBottom(Math.max(0, window.innerHeight - vv.height - vv.offsetTop));
    place();
    vv.addEventListener('resize', place);
    vv.addEventListener('scroll', place);
    return () => {
      vv.removeEventListener('resize', place);
      vv.removeEventListener('scroll', place);
    };
  }, []);

  useEffect(() => setPasteBlocked(false), [focusedId]);

  if (!focusedId) return null;
  const at = () => {
    const el = focusedEditable();
    return (el && getSelectionOffsets(el)?.start) ?? 0;
  };
  const btn = (label: string, icon: IconName, fn: () => void) => (
    <button type="button" aria-label={label} title={label} onClick={fn}>
      <Icon name={icon} size={20} />
    </button>
  );

  return (
    <div
      className="ui-layer mobile-toolbar"
      style={{ bottom }}
      onPointerDown={(e) => e.preventDefault()}
      role="toolbar"
      aria-label={msg().editTools}
    >
      {slash && <BlockStrip slash={slash} />}
      {pasteBlocked && !slash && (
        <div className="paste-blocked" role="status">
          {msg().pasteBlocked}
        </div>
      )}
      <div className="tool-row">
        {btn(msg().insertBlock, 'plus', () => {
          if (slash) return cancelSlash(slash);
          // "/" only opens the row at the start of a word.
          const before = focusedEditable()?.textContent?.[at() - 1];
          if (before && !/\s/.test(before)) document.execCommand('insertText', false, ' ');
          document.execCommand('insertText', false, '/');
        })}
        {canPaste() &&
          btn(msg().paste, 'paste', () => {
            setPasteBlocked(false);
            void pasteFromClipboard(focusedId).then((ok) => setPasteBlocked(!ok));
          })}
        {btn(msg().indent, 'indent', () => indentBlocks([focusedId], { id: focusedId, at: at() }))}
        {btn(msg().outdent, 'outdent', () => outdentBlocks([focusedId], { id: focusedId, at: at() }))}
        {btn(msg().selectBlock, 'select', () => {
          focusedEditable()?.blur();
          selectBlocks([focusedId]);
          const row = document.querySelector(`[data-block-id="${focusedId}"] .handle`);
          const r = row?.getBoundingClientRect();
          useEditor.setState({ blockMenu: { x: r?.left ?? 0, y: r?.bottom ?? 0 } });
        })}
        {btn(msg().undo, 'undo', undo)}
        {btn(msg().redo, 'redo', redo)}
        <span className="spacer" />
        {btn(msg().done, 'chevronDown', () => focusedEditable()?.blur())}
      </div>
    </div>
  );
}

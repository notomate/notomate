import { describe, expect, it } from 'vitest';
import { deleteTextRange, splitHtmlAt } from './splitHtml';
import { htmlToText, sanitizeInline } from './sanitize';
import { matchShortcut } from '../markdownShortcuts';
import { fragmentFromHtml, fragmentFromText, readFragment, readInline, writeFragment, writeInline } from '../clipboard';
import { createBlock } from '../model/tree';
import { setBlocks } from '../blocks/registry';
import { allBlocks } from '../blocks/builtins';

setBlocks(allBlocks);

describe('splitHtmlAt', () => {
  it('splits plain text', () => {
    expect(splitHtmlAt('hello world', 5)).toEqual(['hello', ' world']);
  });

  it('keeps formatting on both halves', () => {
    expect(splitHtmlAt('a<b>bold</b>c', 3)).toEqual(['a<b>bo</b>', '<b>ld</b>c']);
  });

  it('drops the selected range and empty wrappers', () => {
    expect(splitHtmlAt('ab<i>cd</i>ef', 2, 4)).toEqual(['ab', 'ef']);
    expect(splitHtmlAt('abc', 0)).toEqual(['', 'abc']);
    expect(splitHtmlAt('abc', 3)).toEqual(['abc', '']);
  });

  it('deletes a text range', () => {
    expect(deleteTextRange('/head<b>ing</b>', 0, 5)).toBe('<b>ing</b>');
  });
});

describe('sanitizeInline', () => {
  it('keeps whitelisted marks and strips the rest', () => {
    expect(sanitizeInline('<strong>a</strong><em>b</em><script>x</script><span style="color:red">c</span>')).toBe(
      '<b>a</b><i>b</i>c',
    );
  });

  it('only keeps safe links', () => {
    expect(sanitizeInline('<a href="https://x.dev">x</a>')).toBe('<a href="https://x.dev">x</a>');
    expect(sanitizeInline('<a href="javascript:alert(1)">x</a>')).toBe('x');
  });

  it('converts html to text with line breaks', () => {
    expect(htmlToText('a<br>b&amp;c')).toBe('a\nb&c');
  });
});

describe('markdown shortcuts', () => {
  it('matches prefixes typed at the start of a block', () => {
    expect(matchShortcut('# ', 2)?.type).toBe('h1');
    expect(matchShortcut('## ', 3)?.type).toBe('h2');
    expect(matchShortcut('- ', 2)?.type).toBe('bullet');
    expect(matchShortcut('1. ', 3)?.type).toBe('numbered');
    expect(matchShortcut('[] ', 3)?.type).toBe('todo');
    expect(matchShortcut('> ', 2)?.type).toBe('toggle');
    expect(matchShortcut('---', 3)?.type).toBe('divider');
    expect(matchShortcut('hello # ', 8)).toBeNull();
  });
});

describe('fragmentFromText', () => {
  it('builds nested blocks from indented markdown', () => {
    const f = fragmentFromText('# Title\n- one\n  - nested\n- [x] done\n```\ncode\n```');
    const types = f.rootIds.map((id) => f.blocks[id].type);
    expect(types).toEqual(['h1', 'bullet', 'todo', 'code']);
    const one = f.blocks[f.rootIds[1]];
    expect(one.children).toHaveLength(1);
    expect(f.blocks[one.children[0]].html).toBe('nested');
    expect(f.blocks[f.rootIds[2]].props.checked).toBe(true);
  });
});

/** jsdom has no DataTransfer. */
function transfer(types: Record<string, string> = {}) {
  const data = new Map(Object.entries(types));
  return {
    getData: (t: string) => data.get(t) ?? '',
    setData: (t: string, v: string) => void data.set(t, v),
  } as unknown as DataTransfer;
}

describe('copy and paste back', () => {
  it('restores blocks from the HTML alone, line breaks and empty blocks included', () => {
    const a = createBlock('paragraph', 'one<br>two');
    const b = createBlock('paragraph', '');
    const c = createBlock('quote', '引用<br><br>end');
    const frag = { blocks: { [a.id]: a, [b.id]: b, [c.id]: c }, rootIds: [a.id, b.id, c.id] };
    const copied = transfer();
    writeFragment(copied, frag);
    expect(copied.getData('text/plain')).not.toContain('<br');
    expect(readFragment(transfer({ 'text/html': copied.getData('text/html') }))).toEqual(frag);
  });

  it('keeps line breaks of text copied inside one block', () => {
    const copied = transfer();
    writeInline(copied, 'a<br><b>b</b>\nc');
    expect(copied.getData('text/plain')).toBe('a\nb\nc');
    expect(readInline(copied)).toBe('a<br><b>b</b><br>c');
    expect(readInline(transfer({ 'text/html': '<p>a<br>b</p>' }))).toBeNull();
  });

  it('keeps the lines Chrome wraps in <div>', () => {
    expect(sanitizeInline('a<div>b</div><div><br></div><div>c</div>')).toBe('a<br>b<br><br>c');
    expect(sanitizeInline('<p>a</p><p>b</p>')).toBe('a<br>b');
  });

  it('reads a quote once and a code block without its closing newline', () => {
    const f = fragmentFromHtml('<blockquote>\n<p>q<br>r</p>\n</blockquote>\n<pre><code>x\ny\n</code></pre>')!;
    expect(f.rootIds.map((id) => [f.blocks[id].type, f.blocks[id].html])).toEqual([
      ['quote', 'q<br>r'],
      ['code', 'x<br>y'],
    ]);
  });
});

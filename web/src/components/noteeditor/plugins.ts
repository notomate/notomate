import { flushSync } from 'react-dom'
import MarkdownIt from 'markdown-it'
import {
  createBlock,
  fragmentFromHtml,
  insertFragment,
  sanitizeInline,
  textToHtml,
  useEditor,
  type Block,
  type EditorPlugin,
  type Fragment,
  type InlineTriggerItem,
} from '@notomate/editor'
import type { WorkspaceMember } from '@/api/workspace'
import { embedFromLink, isLink, type LinkEmbed } from './embedLinks'

// ---------------------------------------------------------------- paste

const md = new MarkdownIt({ html: false, linkify: true, typographer: false, breaks: true }).enable('table')

const looksLikeMarkdown = (text: string): boolean =>
  [
    /^#{1,6}\s/m,
    /\*\*[^*]+\*\*/,
    /^[-*+]\s/m,
    /^\d+\.\s/m,
    /^>\s/m,
    /```[\s\S]*?```/,
    /`[^`\n]+`/,
    /\[[^\]]+\]\([^)]+\)/,
    /^\|.+\|/m,
    /^---+$/m,
  ].some((p) => p.test(text))

/** Image files on the clipboard (screenshots, copies from a file manager), without duplicates. */
function clipboardImages(data: DataTransfer): File[] {
  const seen = new Set<string>()
  const images: File[] = []
  const add = (file: File | null) => {
    if (!file || !file.type.startsWith('image/')) return
    const key = `${file.name}:${file.size}:${file.type}`
    if (!seen.has(key)) {
      seen.add(key)
      images.push(file)
    }
  }
  Array.from(data.files).forEach(add)
  Array.from(data.items).forEach((item) => {
    try {
      add(item.getAsFile())
    } catch {
      /* not a file */
    }
  })
  return images
}

/** Download an image from another site so it can be uploaded to the workspace. */
async function fetchImageAsFile(src: string): Promise<File | null> {
  try {
    const res = await fetch(src, { mode: 'cors' })
    if (!res.ok) return null
    const blob = await res.blob()
    if (!blob.type.startsWith('image/')) return null
    const ext = blob.type.split('/')[1]?.split('+')[0] || 'png'
    let basename = ''
    try {
      basename = new URL(src).pathname.split('/').pop() || ''
    } catch {
      basename = src.split('/').pop()?.split('?')[0] || ''
    }
    return new File([blob], basename || `image.${ext}`, { type: blob.type })
  } catch {
    return null
  }
}

/** Element that pasted HTML uses for an image being uploaded; the image block parses it. */
export const PENDING_IMAGE_TAG = 'notomate-image'

function imageBlocks(files: File[], startUpload: (file: File) => string): Fragment {
  const blocks = files.map((f) => createBlock('image', '', { name: f.name, uploadId: startUpload(f) }))
  return { blocks: Object.fromEntries(blocks.map((b) => [b.id, b])), rootIds: blocks.map((b) => b.id) }
}

const fragmentOfBlock = (block: Block): Fragment => ({ blocks: { [block.id]: block }, rootIds: [block.id] })

/**
 * Turn a pasted link into its embed block. The link is first pasted as text, so it is
 * there while a share link is looked up, stays if that fails, and comes back on undo.
 */
function pasteEmbed(blockId: string, link: string, embed: LinkEmbed | Promise<LinkEmbed>) {
  const linkHtml = textToHtml(link)
  let target = blockId
  if (useEditor.getState().focusedId === blockId) {
    // Rendered now: a block whose text ends up as it was would not refresh the DOM otherwise.
    flushSync(() => document.execCommand('insertText', false, link))
  } else [target] = insertFragment(blockId, fragmentOfBlock(createBlock('paragraph', linkHtml)))

  const convert = ({ type, props }: LinkEmbed, late: boolean) => {
    const { doc, focusedId } = useEditor.getState()
    const html = doc.blocks[target]?.html
    const at = html?.lastIndexOf(linkHtml) ?? -1
    // Undone, edited or another note by now.
    if (at < 0) return
    const rest = html.slice(0, at) + html.slice(at + linkHtml.length)
    insertFragment(target, fragmentOfBlock(createBlock(type, '', props)), {
      anchorHtml: rest,
      // Do not interrupt someone who typed on during the lookup.
      keepFocus: late && (focusedId !== target || !!rest),
    })
    // The new block is selected: take the caret out of the text left beside it.
    if (!late && rest) (document.activeElement as HTMLElement | null)?.blur()
  }
  if (embed instanceof Promise) {
    embed.then((e) => convert(e, true)).catch((err) => console.warn('Pasted link kept as text', err))
  } else {
    convert(embed, false)
  }
}

/** Text is selected in the block being edited: a pasted link then links that text. */
const hasSelectedText = (blockId: string) =>
  useEditor.getState().focusedId === blockId && window.getSelection()?.isCollapsed === false

/** Marks a link copied out of a note's text, so pasting it back does not turn it into an embed. */
const NOTE_TEXT = '<!--notomate-text-->'

function markCopiedLink(e: ClipboardEvent) {
  const sel = window.getSelection()
  if (e.defaultPrevented || !e.clipboardData || !sel?.rangeCount) return
  if (!(e.target as Element | null)?.closest?.('.note-editor [data-editable-id]')) return
  const text = sel.toString()
  if (!isLink(text.trim())) return
  const holder = document.createElement('div')
  holder.append(sel.getRangeAt(0).cloneContents())
  e.preventDefault()
  e.clipboardData.setData('text/plain', text)
  e.clipboardData.setData('text/html', NOTE_TEXT + sanitizeInline(holder.innerHTML))
  if (e.type === 'cut') document.execCommand('delete')
}

/**
 * Notomate paste handling:
 * 1. image files: inserted at once and uploaded, showing a local preview meanwhile;
 * 2. a link on its own that an embed block supports: converted to that block;
 * 3. HTML with images (copied from a browser): the images are re-uploaded;
 * 4. Markdown text: converted to blocks.
 */
export function pastePlugin(startImageUpload: (file: File) => string): EditorPlugin {
  return {
    name: 'notomate-paste',
    setup() {
      document.addEventListener('copy', markCopiedLink)
      document.addEventListener('cut', markCopiedLink)
      return () => {
        document.removeEventListener('copy', markCopiedLink)
        document.removeEventListener('cut', markCopiedLink)
      }
    },
    onPaste(data, { blockId, plain }) {
      if (plain) return false

      const files = clipboardImages(data)
      if (files.length) {
        insertFragment(blockId, imageBlocks(files, startImageUpload))
        return true
      }

      const link = data.getData('text/plain').trim()
      const html = data.getData('text/html')
      const embed = html.includes(NOTE_TEXT) || hasSelectedText(blockId) ? null : embedFromLink(link)
      if (embed) {
        pasteEmbed(blockId, link, embed)
        return true
      }

      if (html) {
        const parsed = new DOMParser().parseFromString(html, 'text/html')
        const images = Array.from(parsed.querySelectorAll('img'))
        if (!images.length) return false
        void (async () => {
          await Promise.all(
            images.map(async (img) => {
              const src = img.getAttribute('src')
              const file = src ? await fetchImageAsFile(src) : null
              if (!file) {
                img.remove()
                return
              }
              const pending = parsed.createElement(PENDING_IMAGE_TAG)
              pending.setAttribute('data-name', file.name)
              pending.setAttribute('data-upload-id', startImageUpload(file))
              img.replaceWith(pending)
            }),
          )
          const frag = fragmentFromHtml(parsed.body.innerHTML)
          if (frag) insertFragment(blockId, frag)
        })()
        return true
      }

      const text = data.getData('text/plain')
      if (text && looksLikeMarkdown(text)) {
        const frag = fragmentFromHtml(md.render(text))
        if (frag) {
          insertFragment(blockId, frag)
          return true
        }
      }
      return false
    },
  }
}

// ---------------------------------------------------------------- mentions

const escapeHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** `@` suggestions from the workspace members (read when typing, so the list stays current). */
export function mentionPlugin(members: () => WorkspaceMember[], label?: string): EditorPlugin {
  return {
    name: 'notomate-mention',
    inlineTriggers: [
      {
        char: '@',
        label,
        items: (query): InlineTriggerItem[] => {
          const q = query.toLowerCase()
          return members()
            .filter((m) => m.user_name.toLowerCase().includes(q) || m.user_email.toLowerCase().includes(q))
            .slice(0, 8)
            .map((m) => ({
              id: m.user_id,
              label: m.user_name,
              hint: m.user_email,
              html:
                `<span data-mention="" data-id="${escapeHtml(m.user_id)}" data-label="${escapeHtml(m.user_name)}"` +
                ` data-char="@" contenteditable="false">@${escapeHtml(m.user_name)}</span>`,
            }))
        },
      },
    ],
  }
}

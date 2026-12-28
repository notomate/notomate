interface ContentNode {
  type?: string
  text?: string
  content?: ContentNode[]
}

/** The start of a note's text, from its TipTap JSON; empty if it has none. */
export const noteExcerpt = (content: string, maxLength = 200): string => {
  let text = ''
  const visit = (node: ContentNode) => {
    if (text.length > maxLength) return
    if (node.text) text += node.text
    node.content?.forEach(visit)
    // Blocks run together without a space otherwise.
    if (node.type !== 'text') text += ' '
  }
  try {
    visit(JSON.parse(content))
  } catch {
    return ''
  }
  text = text.replace(/\s+/g, ' ').trim()
  return text.length > maxLength ? `${text.slice(0, maxLength).trimEnd()}…` : text
}

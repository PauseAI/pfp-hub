import { parser, RuleType, type MarkdownToJSX } from 'markdown-to-jsx'

// How the hub reads a text in markdown: one reading for the page that shows it
// (components/markdown.tsx) and for the line on a card, so that a card never shows as typed what
// its page shows as a heading, bold or a link.

export const READ_AS = {
  forceBlock: true,
  disableParsingRawHTML: true,
  // Lines between two --- at the top of a text are text, not settings to drop.
  preserveFrontmatter: true,
  // "##Heading" is a heading too, without the space that standard markdown asks for: people
  // forget it (Matilda's feedback of 2026-12-12). A line that starts with a hashtag is then one
  // as well, unless it is typed "\#hashtag".
  enforceAtxHeadings: false,
} satisfies MarkdownToJSX.Options

/** The words of a part of a text, as its page shows them; a picture's are its description. */
function wordsOf(node: MarkdownToJSX.ASTNode): string {
  if (node.type === RuleType.breakLine) return '\n'
  if (node.type === RuleType.image) return node.alt ?? ''
  if ('items' in node) return node.items.map((item) => item.map(wordsOf).join('')).join('\n')
  if ('children' in node) return (node.children ?? []).map(wordsOf).join('')
  return 'text' in node ? (node.text ?? '') : ''
}

/**
 * The line on a card: the first paragraph of a description, as plain text, since a card is one
 * link and shows no markdown. A heading before it is passed, and so is a paragraph that leaves
 * nothing, a picture without a description (rule 68). A text the library cannot read gives no
 * line, and the pages with its card stay up, as its own does (components/markdown.tsx).
 */
export function lineOf(description: string): string {
  try {
    for (const block of parser(description, READ_AS)) {
      const line = block.type === RuleType.heading ? '' : wordsOf(block).trim()
      if (line) return line
    }
    return ''
  } catch {
    return ''
  }
}

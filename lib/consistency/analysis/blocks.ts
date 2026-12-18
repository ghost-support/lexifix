import type { DocumentBlock, Finding, FindingStatus, ParagraphContext } from '../types'

export interface Hit {
  key: string
  original: string
  suggestion: string
  block: DocumentBlock
  start: number
  end: number
}

interface HitDescription {
  key: string
  suggestion: string
}

export interface FindingFields extends Omit<Finding, 'id' | 'original' | 'suggestion' | 'status' | 'locations'> {
  /** Defaults to the first hit's suggestion. Use null for findings that need a human decision. */
  suggestion?: string | null
  status?: FindingStatus
}

const OPENING_QUOTES = new Set(['"', '\u201c'])
const CLOSING_QUOTES = new Set(['"', '\u201d'])

export function buildBlocks(paragraphs: string[], contexts?: ParagraphContext[]): DocumentBlock[] {
  return paragraphs.map((text, index) => ({ id: `p-${index}`, index, text, context: contexts?.[index] }))
}

export function quotedRanges(text: string): Array<[number, number]> {
  const ranges: Array<[number, number]> = []
  let open = -1
  for (let i = 0; i < text.length; i++) {
    const character = text.charAt(i)
    if (open === -1 && OPENING_QUOTES.has(character)) {
      open = i
    } else if (open !== -1 && CLOSING_QUOTES.has(character)) {
      ranges.push([open, i])
      open = -1
    }
  }
  // Treat links, email addresses, DOIs and single-quoted text as protected
  // spans too. Apostrophes within words do not open or close a quotation.
  for (const match of text.matchAll(/(?:https?:\/\/|www\.|\b10\.\d{4,9}\/)\S+|(?<![\w.+-])[\w.+-]+@[\w.-]+|(?<!\w)['‘][^'’\n]+['’](?!\w)/gi)) {
    ranges.push([match.index - 1, match.index + match[0].length])
  }
  return ranges
}

// A block is scanned by multiple rules and once per discovered abbreviation.
const protectedSpans = new WeakMap<DocumentBlock, { text: string; ranges: Array<[number, number]> }>()
export function protectedRanges(block: DocumentBlock) {
  const cached = protectedSpans.get(block)
  if (cached && cached.text === block.text) return cached.ranges
  const ranges = quotedRanges(block.text)
  protectedSpans.set(block, { text: block.text, ranges })
  return ranges
}

export function isInsideRanges(ranges: Array<[number, number]>, index: number): boolean {
  return ranges.some(([open, close]) => index > open && index < close)
}

export const matchStart = (match: RegExpMatchArray): number => match.index ?? 0
export const matchEnd = (match: RegExpMatchArray): number => matchStart(match) + match[0].length

/**
 * Finds every match of a global pattern across the paragraphs. Matches inside
 * quotation marks are skipped; `describe` returns null to ignore a match.
 */
export function findHits(
  blocks: DocumentBlock[],
  pattern: RegExp,
  describe: (match: RegExpMatchArray, block: DocumentBlock) => HitDescription | null,
): Hit[] {
  const hits: Hit[] = []
  for (const block of blocks) {
    const quotes = protectedRanges(block)
    for (const match of block.text.matchAll(pattern)) {
      const start = matchStart(match)
      if (isInsideRanges(quotes, start)) continue
      const description = describe(match, block)
      if (!description) continue
      hits.push({
        key: description.key,
        original: match[0],
        suggestion: description.suggestion,
        block,
        start,
        end: matchEnd(match),
      })
    }
  }
  return hits
}

export function addTo<K, V>(map: Map<K, V[]>, key: K, value: V): void {
  const list = map.get(key)
  if (list) list.push(value)
  else map.set(key, [value])
}

export function groupHits(hits: Hit[]): Hit[][] {
  const groups = new Map<string, Hit[]>()
  for (const hit of hits) addTo(groups, hit.key, hit)
  return [...groups.values()]
}

export function findingFromHits(group: Hit[], fields: FindingFields): Finding {
  const [first] = group
  const { suggestion, status, ...shared } = fields
  return {
    ...shared,
    id: slugify(first.key),
    original: first.original,
    suggestion: suggestion === undefined ? first.suggestion : suggestion,
    status: status ?? 'pending',
    locations: group.map((hit) => ({
      blockId: hit.block.id,
      start: hit.start,
      end: hit.end,
      replacement: hit.suggestion,
    })),
  }
}

export function countBy<T>(items: T[], keyOf: (item: T) => string): Map<string, number> {
  const counts = new Map<string, number>()
  for (const item of items) {
    const key = keyOf(item)
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  return counts
}

/** Returns the most frequent key; on a tie, the one seen first wins. */
export function mostFrequent(counts: Map<string, number>): string {
  let best = ''
  let bestCount = -1
  for (const [form, count] of counts) {
    if (count > bestCount) {
      best = form
      bestCount = count
    }
  }
  return best
}

export function matchCase(source: string, target: string): string {
  if (source.length > 1 && /^[A-Z]+$/.test(source)) return target.toUpperCase()
  const first = source.charAt(0)
  const isCapitalised = first !== first.toLowerCase()
  return isCapitalised ? target.charAt(0).toUpperCase() + target.slice(1) : target
}

export function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

export function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

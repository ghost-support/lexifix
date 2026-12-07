import type { DocumentBlock, EditorialPreferences, Finding } from '../types'
import {
  addTo,
  countBy,
  escapeRegex,
  findHits,
  findingFromHits,
  groupHits,
  isInsideRanges,
  matchCase,
  matchEnd,
  matchStart,
  mostFrequent,
  quotedRanges,
  type Hit,
} from './blocks'

/* ---------- Serial comma ---------- */

const WORD = "[A-Za-z][\\w'-]*"
const PHRASE = `${WORD}(?: ${WORD})?`
const LIST_WITHOUT_SERIAL_COMMA = new RegExp(`\\b(${PHRASE}), (${PHRASE}) and (${WORD})\\b`, 'g')
const LIST_WITH_SERIAL_COMMA = new RegExp(`\\b(${PHRASE}), (${PHRASE}), and (${WORD})\\b`, 'g')

export function buildSerialCommaFindings(blocks: DocumentBlock[], preferences: EditorialPreferences): Finding[] {
  const useComma = preferences.serialComma === 'use'
  const hits = findHits(blocks, useComma ? LIST_WITHOUT_SERIAL_COMMA : LIST_WITH_SERIAL_COMMA, (match) => ({
    key: `serial_comma:${preferences.serialComma}`,
    suggestion: useComma
      ? `${match[1]}, ${match[2]}, and ${match[3]}`
      : `${match[1]}, ${match[2]} and ${match[3]}`,
  }))

  return groupHits(hits).map((group) =>
    findingFromHits(group, {
      category: 'serial_comma',
      subcategory: useComma ? 'Missing serial comma' : 'Extra serial comma',
      explanation: useComma
        ? 'This three-item list has no comma before "and". Your preference is to use the serial comma, which keeps the final items distinct.'
        : 'Your preference is to omit the serial comma. This three-item list can drop it without changing its meaning.',
      severity: 'low',
      confidence: 0.8,
      details: { kind: 'serial_comma', preference: preferences.serialComma },
    }),
  )
}

/* ---------- Hyphenation and compound forms ---------- */

// Each entry lists the forms of one term. Only documents that use more than one form are flagged.
const COMPOUND_FORMS: string[][] = [
  ['co-author', 'coauthor'],
  ['e-mail', 'email'],
  ['non-disclosure', 'nondisclosure'],
  ['decision-making', 'decision making'],
  ['proof-reading', 'proofreading', 'proof reading'],
  ['pre-test', 'pretest'],
  ['post-test', 'posttest'],
  ['self-report', 'self report'],
  ['self-evaluation', 'self evaluation'],
  ['well-being', 'wellbeing'],
  ['on-line', 'online'],
  ['re-analysis', 'reanalysis'],
  ['pre-processing', 'preprocessing'],
  ['data-set', 'dataset', 'data set'],
  ['multi-level', 'multilevel'],
  ['sub-group', 'subgroup'],
]

function compoundFinding(forms: string[], blocks: DocumentBlock[]): Finding | null {
  // The lookahead keeps a plural "s" outside the match, so only the stem is replaced.
  const pattern = new RegExp(`\\b(${forms.map(escapeRegex).join('|')})(?=s?\\b)`, 'gi')
  const occurrences = findHits(blocks, pattern, (match) => ({
    key: `hyphenation:${forms[0]}`,
    suggestion: match[1].toLowerCase(),
  }))

  const counts = countBy(occurrences, (hit) => hit.suggestion)
  if (counts.size < 2) return null

  const chosen = mostFrequent(counts)
  const flagged = occurrences
    .filter((hit) => hit.suggestion !== chosen)
    .map((hit) => ({ ...hit, suggestion: matchCase(hit.original, chosen) }))
  if (flagged.length === 0) return null

  return findingFromHits(flagged, {
    category: 'hyphenation',
    subcategory: 'Compound or prefixed word',
    explanation: `The document uses several forms of this term. "${chosen}" is the most common, so the other forms are flagged to keep the spelling consistent.`,
    severity: 'low',
    confidence: 0.8,
    details: {
      kind: 'hyphenation',
      variants: [...counts].map(([form, count]) => ({ form, count })),
    },
  })
}

export function buildHyphenationFindings(blocks: DocumentBlock[]): Finding[] {
  return COMPOUND_FORMS.flatMap((forms) => {
    const finding = compoundFinding(forms, blocks)
    return finding ? [finding] : []
  })
}

/* ---------- Capitalization of repeated terms ---------- */

const FUNCTION_WORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'by', 'for', 'from', 'in', 'into', 'is', 'it', 'its', 'of', 'on', 'or',
  'our', 'that', 'the', 'their', 'these', 'this', 'to', 'was', 'were', 'with',
])

interface TermOccurrence {
  key: string
  form: string
  block: DocumentBlock
  start: number
  end: number
}

function isSentenceStart(text: string, index: number): boolean {
  const before = text.slice(0, index).trimEnd()
  return before === '' || /[.!?:]$/.test(before)
}

/** Collects runs of `size` words separated by single spaces, skipping sentence starts and quotations. */
function termOccurrences(block: DocumentBlock, size: number): TermOccurrence[] {
  const words = [...block.text.matchAll(/[A-Za-z][A-Za-z'-]*/g)]
  const quotes = quotedRanges(block.text)
  const occurrences: TermOccurrence[] = []

  for (let i = 0; i + size <= words.length; i++) {
    const run = words.slice(i, i + size)
    const isSpaced = run.every(
      (word, j) => j === 0 || block.text.slice(matchEnd(run[j - 1]), matchStart(word)) === ' ',
    )
    const texts = run.map((word) => word[0])
    if (!isSpaced || texts.some((text) => FUNCTION_WORDS.has(text.toLowerCase()))) continue

    const start = matchStart(run[0])
    if (isSentenceStart(block.text, start) || isInsideRanges(quotes, start)) continue

    occurrences.push({
      key: texts.join(' ').toLowerCase(),
      form: texts.join(' '),
      block,
      start,
      end: matchEnd(run[size - 1]),
    })
  }
  return occurrences
}

export function buildCapitalizationFindings(blocks: DocumentBlock[]): Finding[] {
  const triples = blocks.flatMap((block) => termOccurrences(block, 3))
  const triplesByBlock = new Map<string, TermOccurrence[]>()
  for (const triple of triples) addTo(triplesByBlock, triple.block.id, triple)

  // A two-word run inside a three-word term is part of that term, so it is not counted separately.
  const pairs = blocks
    .flatMap((block) => termOccurrences(block, 2))
    .filter((pair) =>
      !(triplesByBlock.get(pair.block.id) ?? []).some(
        (triple) => pair.start < triple.end && triple.start < pair.end,
      ),
    )

  const byTerm = new Map<string, TermOccurrence[]>()
  for (const occurrence of [...triples, ...pairs]) addTo(byTerm, occurrence.key, occurrence)

  return [...byTerm.values()].flatMap((occurrences) => {
    const counts = countBy(occurrences, (occurrence) => occurrence.form)
    if (counts.size < 2) return []

    const chosen = mostFrequent(counts)
    const hits: Hit[] = occurrences
      .filter((occurrence) => occurrence.form !== chosen)
      .map((occurrence) => ({
        key: `capitalization:${occurrence.key}`,
        original: occurrence.form,
        suggestion: chosen,
        block: occurrence.block,
        start: occurrence.start,
        end: occurrence.end,
      }))

    return [
      findingFromHits(hits, {
        category: 'capitalization',
        subcategory: 'Inconsistent capitalization',
        explanation: `"${chosen}" is the most common form of this term, but other mid-sentence uses capitalize it differently. Choose one form and apply it throughout.`,
        severity: 'low',
        confidence: 0.75,
        details: {
          kind: 'capitalization',
          term: occurrences[0].key,
          variants: [...counts].map(([form, count]) => ({ form, count })),
          excludedContexts: ['Sentence starts', 'Quotations'],
        },
      }),
    ]
  })
}

/* ---------- Spacing around punctuation ---------- */

export function buildSpacingFindings(blocks: DocumentBlock[]): Finding[] {
  const extraSpaces = findHits(blocks, / {2,}/g, () => ({ key: 'spacing:extra-spaces', suggestion: ' ' }))
  const spaceBefore = findHits(blocks, /\s+([,.;:!?])/g, (match) => ({
    key: 'spacing:space-before-punctuation',
    suggestion: match[1],
  }))

  const missingAfter = findHits(blocks, /\b([A-Za-z]{2,})([,;:.!?])([A-Za-z]{2,})\b/g, (match, block) => {
    // Addresses and URLs contain punctuation without spaces by design.
    if (/@|https?:|www\./i.test(block.text)) return null
    return {
      key: 'spacing:missing-space-after-punctuation',
      suggestion: `${match[1]}${match[2]} ${match[3]}`,
    }
  })

  return [
    ...groupHits(extraSpaces).map((group) =>
      findingFromHits(group, {
        category: 'spacing',
        subcategory: 'Extra spaces',
        explanation: 'Replace consecutive spaces with a single space.',
        severity: 'low',
        confidence: 0.9,
        details: { kind: 'spacing', spacingType: 'extra_space' },
      }),
    ),
    ...groupHits(spaceBefore).map((group) =>
      findingFromHits(group, {
        category: 'spacing',
        subcategory: 'Space before punctuation',
        explanation: 'Remove the space before this punctuation mark.',
        severity: 'low',
        confidence: 0.9,
        details: { kind: 'spacing', spacingType: 'extra_space' },
      }),
    ),
    ...groupHits(missingAfter).map((group) =>
      findingFromHits(group, {
        category: 'spacing',
        subcategory: 'Missing space after punctuation',
        explanation: 'Add a space after this punctuation mark.',
        severity: 'low',
        confidence: 0.8,
        details: { kind: 'spacing', spacingType: 'missing_space' },
      }),
    ),
  ]
}

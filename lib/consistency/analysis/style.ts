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
  protectedRanges,
  type Hit,
} from './blocks'

/* ---------- Serial comma ---------- */

// Match the join only so accepting punctuation preserves edits to list items.
const JOIN = /,?\s+(?:and|or|nor)(?=\s+[\p{L}\d])/giu

// These often introduce a clause, an example or a parenthetical aside.
const INTRODUCTION = /^(?:however|therefore|thus|finally|first|next|also|instead|for example|in conclusion|when|while|although|if|after|before|during|because|since|despite|in|on|at|as|to|for|by|with|without|from|given|according to)\b/i
const ASIDE = /^(?:so|such as|namely|including|especially|whether|which|where|who|whose|whom|along with|e\.g\.|i\.e\.|either|neither|both|according to|earlier|later)\b/i
const CLAUSE = /\b(?:is|are|was|were|has|have|had|will|would|could|should|but|and|or|then|that|between|through|while|whether)\b/i

export function buildSerialCommaFindings(blocks: DocumentBlock[], preferences: EditorialPreferences): Finding[] {
  const useComma = preferences.serialComma === 'use'
  const hits = findHits(blocks, JOIN, (match, block) => {
    const join = match[0]
    if (join.startsWith(',') === useComma) return null
    const prefix = block.text.slice(Math.max(0, matchStart(match) - 200), matchStart(match))
    const clause = prefix.split(/[.!?;:\n]/).pop()!
    const items = clause.split(/,\s+/)
    if (items.length < 2) return null
    const middle = items.at(-1)!
    if (!/^[\p{L}\d'’-]+(?:\s+[\p{L}\d'’-]+){0,5}$/u.test(middle)) return null
    if (CLAUSE.test(middle) || INTRODUCTION.test(middle) || ASIDE.test(middle)) return null
    if (items.length === 2 && INTRODUCTION.test(items[0].trim())) return null
    if (/\b(?:right|whether|either|neither|both)$/i.test(middle)) return null
    const previous = items.at(-2)!.trim()
    if (/\b(?:where|according to)\b/i.test(previous) || /\d{4}\)$/.test(previous)) return null
    // Long, unmatched participial modifiers are rarely parallel list items.
    const head = middle.split(/\s+/)[0]
    if (/^(?:\w+ing|\w{4,}ed|driven)$/i.test(head) && /\s(?:a|an|the|to|by|on|for)\s/i.test(middle)
      && !/\b\w+ing\b/i.test(previous)) return null
    if (ASIDE.test(previous)) return null
    const after = block.text.slice(matchEnd(match))
    if (/^\s+(?:we|they|he|she|it|you|I|then|not)\b/i.test(after)) return null
    return {
      key: `serial_comma:${preferences.serialComma}:${block.id}:${matchStart(match)}`,
      suggestion: useComma ? ',' + join : join.slice(1),
    }
  })

  return groupHits(hits).map((group) =>
    findingFromHits(group, {
      category: 'serial_comma',
      subcategory: useComma ? 'Missing serial comma' : 'Extra serial comma',
      explanation: useComma
        ? 'Check this list for a comma before the final conjunction.'
        : 'Your preference is to omit the serial comma. Remove it if the list stays clear.',
      severity: 'low',
      confidence: 0.8,
      details: { kind: 'serial_comma', preference: preferences.serialComma },
    }),
  )
}

/* ---------- Hyphenation and compound forms ---------- */

// Each entry lists the forms of one term. Only documents that use more than one form are flagged.
const COMPOUND_FORMS: string[][] = [
  ['follow-up', 'followup'],
  ['long-term', 'longterm'],
  ['short-term', 'shortterm'],
  ['meta-analysis', 'metaanalysis'],
  ['cross-sectional', 'crosssectional'],
  ['multi-centre', 'multicentre'],
  ['multi-center', 'multicenter'],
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
  const pattern = new RegExp(`\\b(${forms.map(escapeRegex).join('|').replaceAll('-', '[-‐‑–]')})(?=s?\\b)`, 'gi')
  const occurrences = findHits(blocks, pattern, (match) => ({
    key: `hyphenation:${forms[0]}`,
    suggestion: match[1].toLowerCase().replace(/[‐‑–]/g, '-'),
  }))

  const counts = countBy(occurrences, (hit) => hit.suggestion)
  if (!counts.size) return null

  const chosen = mostFrequent(counts)
  const flagged = occurrences
    .filter((hit) => hit.suggestion !== chosen || hit.original.includes('–'))
    .map((hit) => ({ ...hit, suggestion: matchCase(hit.original, chosen) }))
  if (flagged.length === 0) return null

  return findingFromHits(flagged, {
    category: 'hyphenation',
    subcategory: 'Compound or prefixed word',
    explanation: counts.size === 1
      ? 'Use a hyphen to join the parts of this compound.'
      : `Use "${chosen}" consistently. The most frequent form is suggested, with the first use breaking ties.`,
    severity: 'low',
    confidence: 0.8,
    details: {
      kind: 'hyphenation',
      variants: [...counts].map(([form, count]) => ({ form, count })),
    },
  })
}

export function buildHyphenationFindings(blocks: DocumentBlock[]): Finding[] {
  const ranges = findHits(blocks, /(?<![\w.\-–/+−:])\d+(?:\.\d+)?\s*[-‐‑—–]\s*\d+(?:\.\d+)?(?![\w/–:\-]|\.\d)/g, (match, block) => {
    const [low, high] = match[0].split(/\s*[-‐‑—–]\s*/)
    const suggestion = low + '–' + high
    if (Number(low) >= Number(high) || match[0] === suggestion) return null
    const before = block.text.slice(Math.max(0, matchStart(match) - 25), matchStart(match))
    if (/(?:[=+×÷]|\b(?:between|from|minus))\s*$/i.test(before)) return null
    return { key: `hyphenation:numeric-range:${block.id}:${matchStart(match)}`, suggestion }
  })
  const rangeFindings = groupHits(ranges).map((group) => findingFromHits(group, {
    category: 'hyphenation',
    subcategory: 'En dash in a number range',
    explanation: 'Use an unspaced en dash for a range such as 12–15. Check that the numbers represent a range.',
    severity: 'low',
    confidence: 0.85,
    details: { kind: 'hyphenation', variants: [...countBy(group, (hit) => hit.original)].map(([form, count]) => ({ form, count })) },
  }))
  return rangeFindings.concat(COMPOUND_FORMS.flatMap((forms) => {
    const finding = compoundFinding(forms, blocks)
    return finding ? [finding] : []
  }))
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
  const quotes = protectedRanges(block)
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
  const byTerm = new Map<string, TermOccurrence[]>()
  const covered = new Map<string, TermOccurrence[]>()
  for (const size of [3, 2, 1]) {
    for (const block of blocks) {
      if (block.context?.kind === 'heading') continue
      for (const term of termOccurrences(block, size)) {
        if (size === 1 && (term.form.length < 4 || term.form === term.form.toUpperCase())) continue
        addTo(byTerm, term.key, term)
      }
    }
  }

  // Only suppress shorter terms when a longer inconsistent term actually
  // accounts for the same occurrences.
  return [...byTerm.values()].flatMap((terms) => {
    if (terms.length < 2 || terms.every((term) => term.form === terms[0].form)) return []
    const occurrences = terms.filter((term) => !(covered.get(term.block.id) ?? []).some(
      (other) => term.start < other.end && other.start < term.end,
    ))
    const counts = countBy(occurrences, (occurrence) => occurrence.form)
    if (counts.size < 2) return []

    for (const term of occurrences) addTo(covered, term.block.id, term)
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
        explanation: `Mid-sentence uses vary. The most frequent form is "${chosen}", with the first use breaking ties.`,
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

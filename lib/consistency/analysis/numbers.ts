import type { DocumentBlock, EditorialPreferences, Finding } from '../types'
import { findHits, protectedRanges, isInsideRanges, findingFromHits, groupHits, matchCase, matchStart, type Hit } from './blocks'

const DIGIT_WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine']
const TEEN_WORDS = ['ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen']
const TENS_WORDS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety']
const UNIT = '(?:minutes?|hours?|seconds?|days?|weeks?|months?|years?|km|kg|mg|ml|cm|mm|m|g|l|µg|μg|ms|hz|mmhg|°[cf]|kilograms?|grams?|kilomet(?:er|re)s?|met(?:er|re)s?|lit(?:er|re)s?|percent|per\\s+cent)\\b|%'

const UNIT_AHEAD = new RegExp(`^\\s*(?:${UNIT})`, 'i')
const DIGIT_WORD_BEFORE_UNIT = new RegExp(`\\b(${DIGIT_WORDS.join('|')})(?=\\s+(?:${UNIT}))`, 'gi')

// A single digit that is not part of a larger number, decimal, or code.
const RANGE_EDGE = /[-‐‑–—−]/
function inRange(text: string, index: number, length: number) {
  const before = text.slice(Math.max(0, index - 12), index).trimEnd()
  const after = text.slice(index + length, index + length + 12).trimStart()
  return RANGE_EDGE.test(before.slice(-1)) || RANGE_EDGE.test(after[0] ?? '')
}

const SINGLE_DIGIT = /(?<![\w.,:%/=<>+-])(\d)(?![\w%/:-]|[.,]\d)/g
const SINGLE_DIGIT_TOKEN = /(?<![\w.,:%/=-])\d(?![\w%/:-]|[.,]\d)/
const TWO_DIGIT_TOKEN = /(?<![\w.,:%/-])\d{2}(?![\w%/:-]|\d|[.,]\d)/
const NUMERIC_TOKEN = /(?<![\w/])\d+(?:[.,]\d+)*(?![\w/])/
const SPELLED_NUMBER_TOKEN = new RegExp(`\\b(?:${[...DIGIT_WORDS, ...TEEN_WORDS, ...TENS_WORDS.filter(Boolean)].join('|')})(?:-(?:${DIGIT_WORDS.slice(1).join('|')}))?\\b`, 'i')

// A numeral (optionally with thousands separators, decimals, or a percent sign) ending at a word boundary.
const NUMERAL = /(?<![\w.,])(\d{1,3}(?:,\d{3})+|\d+)(\.\d+)?(%|\s+per\s?cent\b)?(?=[\s,;:)]|$)/g

// Digits after these words are identifiers (Table 1, Wave 2, n = 3) rather than quantities.
const IDENTIFIER_BEFORE = /(?:\b(?:table|figure|fig\.|eq\.|p\.|pp\.|ref\.|section|step|study|wave|grade|stage|level|chapter|experiment|item|question|version|no\.|trial|page|round|phase|condition|group|session|set|model|type)|=|<|>|\bn)\s*$/i

// Days in dates ("December 6", "6 December") are handled by the date rule.
const MONTH_NAME = '(?:January|February|March|April|May|June|July|August|September|October|November|December)'
const MONTH_BEFORE = new RegExp(`\\b${MONTH_NAME}\\s+$`)
const MONTH_AHEAD = new RegExp(`^\\s+(?:of\\s+)?${MONTH_NAME}\\b`)

// A full stop after these is an abbreviation, not the end of a sentence.
const ABBREVIATION_BEFORE = /\b(?:e\.g|i\.e|etc|vs|approx|ca|cf|fig|figs|no|nos|p|pp|vol|eq|ref|al|dr|mr|mrs|ms|prof|st)\.$/i

/** True when `index` is the first word of a sentence: paragraph start, or after ., ! or ? and a space. */
export function isSentenceStart(text: string, index: number): boolean {
  const before = text.slice(0, index)
  if (/^\s*["\u201c'\u2018(]*$/.test(before)) return true
  const boundary = before.match(/([.!?])["\u201d'\u2019)]*\s+["\u201c'\u2018(]*$/)
  if (!boundary || boundary.index === undefined) return false
  return !ABBREVIATION_BEFORE.test(before.slice(0, boundary.index + 1))
}

function belowHundred(n: number): string {
  if (n < 10) return DIGIT_WORDS[n]
  if (n < 20) return TEEN_WORDS[n - 10]
  const ones = n % 10
  return TENS_WORDS[Math.floor(n / 10)] + (ones ? `-${DIGIT_WORDS[ones]}` : '')
}

function belowThousand(n: number): string {
  if (n < 100) return belowHundred(n)
  const rest = n % 100
  return `${DIGIT_WORDS[Math.floor(n / 100)]} hundred${rest ? ` ${belowHundred(rest)}` : ''}`
}

/** Spells out whole numbers below one million, e.g. 1,250 → "one thousand two hundred fifty". */
export function numberToWords(n: number): string {
  if (n < 1000) return belowThousand(n)
  const rest = n % 1000
  return `${belowThousand(Math.floor(n / 1000))} thousand${rest ? ` ${belowThousand(rest)}` : ''}`
}

interface SentenceStartHit extends Hit {
  needsReview: boolean
}

function sentenceStartHits(blocks: DocumentBlock[], preferences: EditorialPreferences): SentenceStartHit[] {
  const percentWord = preferences.spelling !== 'american' ? 'per cent' : 'percent'
  const hits: SentenceStartHit[] = []
  for (const block of blocks) {
    if (block.context?.kind === 'heading' || block.context?.kind === 'table') continue
    const quotes = protectedRanges(block)
    for (const match of block.text.matchAll(NUMERAL)) {
      const start = matchStart(match)
      if (isInsideRanges(quotes, start) || !isSentenceStart(block.text, start)) continue
      if (inRange(block.text, start, match[0].length) || MONTH_AHEAD.test(block.text.slice(start + match[0].length))) continue
      if (/^\s*\($/.test(block.text.slice(0, start))) continue
      const [original, integerPart, decimalPart, percent] = match
      const atParagraphStart = block.text.slice(0, start).trim() === ''
      // Section numbers and numbered headings, such as "3.2 Methods" or "2 Results".
      if (atParagraphStart && block.text.length < 80 && /^\s+[A-Z][^.!?]*$/.test(block.text.slice(start + original.length)))
        continue

      const value = Number(integerPart.replace(/,/g, ''))
      const isYear = !integerPart.includes(',') && integerPart.length === 4 && value >= 1000 && value <= 2099
      const needsReview = Boolean(decimalPart) || isYear || value >= 1_000_000
      const words = needsReview ? '' : numberToWords(value) + (percent ? ` ${percentWord}` : '')
      hits.push({
        key: `number_format:sentence-start:${integerPart}:${decimalPart ?? 'whole'}:${percent ? 'percent' : 'plain'}`,
        original,
        suggestion: needsReview ? original : matchCase('A', words),
        block,
        start,
        end: start + original.length,
        needsReview,
      })
    }
  }
  return hits
}

function spellOutHits(blocks: DocumentBlock[], unitsAsNumerals: boolean, skipSentenceStart: boolean): Hit[] {
  return findHits(blocks, SINGLE_DIGIT, (match, block) => {
    const start = matchStart(match)
    if (block.context?.kind === 'heading' || block.context?.kind === 'table' || inRange(block.text, start, 1)) return null
    if (skipSentenceStart && isSentenceStart(block.text, start)) return null
    if (IDENTIFIER_BEFORE.test(block.text.slice(Math.max(0, start - 30), start))) return null
    if (unitsAsNumerals && UNIT_AHEAD.test(block.text.slice(start + 1))) return null
    if (MONTH_BEFORE.test(block.text.slice(Math.max(0, start - 12), start)) || MONTH_AHEAD.test(block.text.slice(start + 1)))
      return null
    return { key: `number_format:spell-out:${match[1]}`, suggestion: matchCase(isSentenceStart(block.text, start) ? 'A' : 'a', DIGIT_WORDS[Number(match[1])]) }
  })
}

function unitNumeralHits(blocks: DocumentBlock[], skipSentenceStart: boolean): Hit[] {
  return findHits(blocks, DIGIT_WORD_BEFORE_UNIT, (match, block) => {
    if (block.context?.kind === 'heading' || block.context?.kind === 'table') return null
    if (inRange(block.text, matchStart(match), match[0].length)) return null
    if (skipSentenceStart && isSentenceStart(block.text, matchStart(match))) return null
    return {
      key: `number_format:unit-numeral:${match[1].toLowerCase()}`,
      suggestion: String(DIGIT_WORDS.indexOf(match[1].toLowerCase())),
    }
  })
}

function mixedSentenceHits(blocks: DocumentBlock[]): Hit[] {
  const hits: Hit[] = []
  for (const block of blocks) {
    if (block.context?.kind === 'heading' || block.context?.kind === 'table') continue
    const quotes = protectedRanges(block)
    for (const match of block.text.matchAll(/(?:[^.!?]|\.(?=\d))+[.!?]*/g)) {
      const raw = match[0]
      const sentence = raw.trim()
      if (quotes.some(([open, close]) => open < matchStart(match) + raw.length && close > matchStart(match))) continue
      // Exempt quantities should not trigger a second warning about style.
      const prose = sentence.replace(/\b\d+(?:\.\d+)?(?:\s*[-–—]\s*\d+)?\b/g, (token, index: number) => {
        const before = sentence.slice(0, index)
        const after = sentence.slice(index + token.length)
        if (token.includes('.') || RANGE_EDGE.test(token) || IDENTIFIER_BEFORE.test(before) || UNIT_AHEAD.test(after) ||
          MONTH_AHEAD.test(after) || MONTH_BEFORE.test(before) || /^\d{4}$/.test(token)) return ' '
        return token
      })
      const hasSingleDigit = SINGLE_DIGIT_TOKEN.test(prose)
      const hasDoubleDigit = TWO_DIGIT_TOKEN.test(prose)
      if (!(hasSingleDigit && hasDoubleDigit) && !(NUMERIC_TOKEN.test(prose) && SPELLED_NUMBER_TOKEN.test(prose))) continue
      const start = matchStart(match) + raw.indexOf(sentence)
      hits.push({
        key: `number_format:mixed-sentence:${block.id}:${start}`,
        original: sentence,
        suggestion: sentence,
        block,
        start,
        end: start + sentence.length,
      })
    }
  }
  return hits
}

export function buildNumberFindings(blocks: DocumentBlock[], preferences: EditorialPreferences): Finding[] {
  const { unitsAsNumerals, spellOutSentenceStart, flagMixedSentences } = preferences.numberRules
  const category = 'number_format' as const

  const sentenceStart = spellOutSentenceStart
    ? groupHits(sentenceStartHits(blocks, preferences)).map((group) => {
        const needsReview = (group[0] as SentenceStartHit).needsReview
        return findingFromHits(group, {
          category,
          subcategory: 'Sentence starts with a number',
          explanation: needsReview
            ? 'A sentence should not begin with a numeral. This number is a year, decimal, or very large value that reads awkwardly when spelled out, so rephrase the sentence (for example, "In 2020, …") instead.'
            : 'A sentence should not begin with a numeral. Spell the number out, or rephrase so the number appears later in the sentence.',
          suggestion: needsReview ? null : undefined,
          status: needsReview ? 'manual_review' : 'pending',
          severity: 'medium',
          confidence: needsReview ? 0.7 : 0.9,
          details: { kind: 'number_format', ruleType: 'sentence_start', ambiguous: needsReview },
        })
      })
    : []

  const spellOut = groupHits(spellOutHits(blocks, unitsAsNumerals, spellOutSentenceStart)).map((group) =>
    findingFromHits(group, {
      category,
      subcategory: 'Spell out 0–9',
      explanation: 'Numbers from zero to nine are spelled out in running text in your standard.',
      severity: 'low',
      confidence: 0.92,
      details: { kind: 'number_format', ruleType: 'spell_out', ambiguous: false },
    }),
  )

  const unitNumerals = unitsAsNumerals
    ? groupHits(unitNumeralHits(blocks, spellOutSentenceStart)).map((group) =>
        findingFromHits(group, {
          category,
          subcategory: 'Units use numerals',
          explanation: 'Measurements use numerals before their units, even when the number is between zero and nine.',
          severity: 'low',
          confidence: 0.92,
          details: { kind: 'number_format', ruleType: 'unit_numeral', ambiguous: false },
        }),
      )
    : []

  const mixed = flagMixedSentences
    ? groupHits(mixedSentenceHits(blocks)).map((group) =>
        findingFromHits(group, {
          category,
          subcategory: 'Mixed number styles',
          explanation:
            'This sentence mixes number styles or single- and double-digit numerals. The right form depends on context, so it is flagged for manual review rather than changed.',
          suggestion: null,
          status: 'manual_review',
          severity: 'medium',
          confidence: 0.6,
          details: { kind: 'number_format', ruleType: 'chicago_mixed', ambiguous: true },
        }),
      )
    : []

  return [...sentenceStart, ...spellOut, ...unitNumerals, ...mixed]
}

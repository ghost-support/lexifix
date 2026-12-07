import type { DocumentBlock, EditorialPreferences, Finding } from '../types'
import { findHits, findingFromHits, groupHits, matchStart, type Hit } from './blocks'

const DIGIT_WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine']
const MONTHS = 'January|February|March|April|May|June|July|August|September|October|November|December'
const UNIT = '(?:minutes?|hours?|seconds?|days?|weeks?|months?|years?|km|kg|mg|ml|cm|mm|percent)\\b|%'

const UNIT_AHEAD = new RegExp(`^\\s*(?:${UNIT})`, 'i')
const DIGIT_WORD_BEFORE_UNIT = new RegExp(`\\b(${DIGIT_WORDS.join('|')})(?=\\s+(?:${UNIT}))`, 'gi')
const ORDINAL_DATE = new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th) (${MONTHS})\\b`, 'g')

// A single digit that is not part of a larger number, decimal, or code.
const SINGLE_DIGIT = /(?<![\w.,:%/=<>+-])(\d)(?![\w%/:-]|[.,]\d)/g
const SINGLE_DIGIT_TOKEN = /(?<![\w.,:%/=-])\d(?![\w%/:-]|[.,]\d)/
const TWO_DIGIT_TOKEN = /(?<![\w.,:%/-])\d{2}(?![\w%/:-]|\d|[.,]\d)/

// Digits after these words are identifiers (Table 1, Wave 2, n = 3) rather than quantities.
const IDENTIFIER_BEFORE = /(?:\b(?:table|figure|fig\.|section|step|study|wave|grade|stage|level|chapter|experiment|item|question|version|no\.|trial|page|round|phase|condition|group|session|set|model)|=|<|>|\bn)\s*$/i

function spellOutHits(blocks: DocumentBlock[], unitsAsNumerals: boolean): Hit[] {
  return findHits(blocks, SINGLE_DIGIT, (match, block) => {
    const start = matchStart(match)
    if (IDENTIFIER_BEFORE.test(block.text.slice(Math.max(0, start - 30), start))) return null
    if (unitsAsNumerals && UNIT_AHEAD.test(block.text.slice(start + 1))) return null
    return { key: 'number_format:spell-out', suggestion: DIGIT_WORDS[Number(match[1])] }
  })
}

function unitNumeralHits(blocks: DocumentBlock[]): Hit[] {
  return findHits(blocks, DIGIT_WORD_BEFORE_UNIT, (match) => ({
    key: 'number_format:unit-numeral',
    suggestion: String(DIGIT_WORDS.indexOf(match[1].toLowerCase())),
  }))
}

function ordinalDateHits(blocks: DocumentBlock[]): Hit[] {
  return findHits(blocks, ORDINAL_DATE, (match) => ({
    key: 'number_format:date-ordinal',
    suggestion: `${match[1]} ${match[2]}`,
  }))
}

function mixedSentenceHits(blocks: DocumentBlock[]): Hit[] {
  const hits: Hit[] = []
  for (const block of blocks) {
    for (const match of block.text.matchAll(/[^.!?]+[.!?]*/g)) {
      const raw = match[0]
      const sentence = raw.trim()
      if (!SINGLE_DIGIT_TOKEN.test(sentence) || !TWO_DIGIT_TOKEN.test(sentence)) continue
      const start = matchStart(match) + raw.indexOf(sentence)
      hits.push({
        key: 'number_format:mixed-sentence',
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
  const { unitsAsNumerals, dateTimeConventions, flagMixedSentences } = preferences.numberRules
  const category = 'number_format' as const

  const spellOut = groupHits(spellOutHits(blocks, unitsAsNumerals)).map((group) =>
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
    ? groupHits(unitNumeralHits(blocks)).map((group) =>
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

  const dates = dateTimeConventions
    ? groupHits(ordinalDateHits(blocks)).map((group) =>
        findingFromHits(group, {
          category,
          subcategory: 'Date format',
          explanation: 'Day-month dates in running text drop the ordinal suffix in this house style.',
          severity: 'low',
          confidence: 0.87,
          details: { kind: 'number_format', ruleType: 'date', ambiguous: false },
        }),
      )
    : []

  const mixed = flagMixedSentences
    ? groupHits(mixedSentenceHits(blocks)).map((group) =>
        findingFromHits(group, {
          category,
          subcategory: 'Mixed single and double digits',
          explanation:
            'This sentence mixes single- and double-digit numbers. The right form depends on the house rule, so it is flagged for manual review rather than changed.',
          suggestion: null,
          status: 'manual_review',
          severity: 'medium',
          confidence: 0.6,
          details: { kind: 'number_format', ruleType: 'chicago_mixed', ambiguous: true },
        }),
      )
    : []

  return [...spellOut, ...unitNumerals, ...dates, ...mixed]
}

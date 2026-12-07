import type { DocumentBlock, EditorialPreferences, Finding } from '../types'
import { findHits, findingFromHits, groupHits, matchCase, matchStart, type Hit } from './blocks'

/* ---------- "data" as a plural noun ---------- */

const PLURAL_VERB: Record<string, string> = {
  was: 'were',
  is: 'are',
  has: 'have',
  does: 'do',
  "wasn't": "weren't",
  "isn't": "aren't",
  "hasn't": "haven't",
  "doesn't": "don't",
  shows: 'show',
  suggests: 'suggest',
  indicates: 'indicate',
  reveals: 'reveal',
  demonstrates: 'demonstrate',
  supports: 'support',
  confirms: 'confirm',
  provides: 'provide',
  appears: 'appear',
  seems: 'seem',
  comes: 'come',
  includes: 'include',
  contains: 'contain',
}

const ADVERB = '(?:also|then|further|not|subsequently|initially|first|only|typically|usually|clearly|largely|still)'
const VERB = `(${Object.keys(PLURAL_VERB)
  .map((verb) => verb.replace("'", "['\u2019]"))
  .join('|')})`
const DATA_VERB = new RegExp(`\\bdata\\s+(?:${ADVERB}\\s+)?${VERB}(?![\\w'\u2019])`, 'gi')

// "this data" is singular; compounds such as "this data set" are left alone.
const DATA_COMPOUND = '(?:sets?|base|bases|points?|collection|analysis|files?|sources?|entry|frame|matrix|management|protection|sharing|availability|statement|extraction|processing|cleaning|quality|structure|type|science|scientist)'
const THIS_DATA = new RegExp(`\\b(this)\\s+data\\b(?!\\s+${DATA_COMPOUND}\\b|-)`, 'gi')

// When "data" follows a preposition it is usually not the subject (the quality of the data is …).
const PREPOSITION_BEFORE = /\b(?:of|for|with|on|from|in|to|by|into|about|without|using|across)\s+(?:(?:the|these|this|such|all|any|our|their|its)\s+)?(?:[\w-]+\s+)?$/i

function dataVerbHits(blocks: DocumentBlock[]): Hit[] {
  return findHits(blocks, DATA_VERB, (match, block) => {
    const start = matchStart(match)
    if (PREPOSITION_BEFORE.test(block.text.slice(Math.max(0, start - 40), start))) return null
    const verb = match[1]
    const plural = PLURAL_VERB[verb.toLowerCase().replace('\u2019', "'")]
    if (!plural) return null
    const pluralVerb = verb.includes('\u2019') ? plural.replace("'", '\u2019') : plural
    const verbIndex = match[0].length - verb.length
    return {
      key: `data_usage:verb:${verb.toLowerCase()}`,
      suggestion: match[0].slice(0, verbIndex) + matchCase(verb, pluralVerb),
    }
  })
}

function thisDataHits(blocks: DocumentBlock[]): Hit[] {
  return findHits(blocks, THIS_DATA, (match) => ({
    key: 'data_usage:determiner:this',
    suggestion: `${matchCase(match[1], 'these')}${match[0].slice(match[1].length)}`,
  }))
}

export function buildDataUsageFindings(blocks: DocumentBlock[], _preferences: EditorialPreferences): Finding[] {
  const verbs = groupHits(dataVerbHits(blocks)).map((group) =>
    findingFromHits(group, {
      category: 'data_usage',
      subcategory: 'Plural verb with "data"',
      explanation:
        'In formal and academic writing, "data" is the plural of "datum", so it takes a plural verb: "the data were extracted", not "the data was extracted".',
      severity: 'medium',
      confidence: 0.85,
      details: { kind: 'data_usage', issueType: 'singular_verb' },
    }),
  )

  const determiners = groupHits(thisDataHits(blocks)).map((group) =>
    findingFromHits(group, {
      category: 'data_usage',
      subcategory: 'Plural determiner with "data"',
      explanation: 'Because "data" is plural, use "these data" rather than "this data".',
      severity: 'low',
      confidence: 0.85,
      details: { kind: 'data_usage', issueType: 'singular_determiner' },
    }),
  )

  return [...verbs, ...determiners]
}

/* ---------- First person ---------- */

const SINGULAR_NOUNS = [
  'study',
  'research',
  'paper',
  'work',
  'analysis',
  'article',
  'sample',
  'model',
  'approach',
  'method',
  'methodology',
  'experiment',
  'survey',
  'review',
  'investigation',
  'framework',
  'hypothesis',
  'project',
  'design',
  'intervention',
  'dataset',
  'cohort',
  'trial',
]
const PLURAL_THESE = ['findings', 'results', 'data', 'analyses', 'hypotheses', 'observations', 'conclusions']
const PLURAL_THE = ['participants', 'respondents', 'methods', 'experiments', 'samples', 'models', 'interviews', 'measures']

const OUR_NOUN = new RegExp(
  `\\b(our)\\s+(?:(current|present|own)\\s+)?(${[...SINGULAR_NOUNS, ...PLURAL_THESE, ...PLURAL_THE].join('|')})\\b`,
  'gi',
)
// "us" is case-sensitive so that "US" (United States) is not flagged.
const PRONOUN = /\b(?:[Ww]e|WE|[Oo]ur|[Oo]urs|[Oo]urselves|[Mm]y|[Mm]ine|me|[Mm]yself|us)\b|\bI\b(?=\s+[a-z])/g
// "Phase I", "Type I error", "Study I" use the Roman numeral, not the pronoun.
const ROMAN_NUMERAL_CONTEXT = /\b(?:phase|type|study|experiment|class|grade|level|part|chapter|section|appendix|table|figure|wave|stage|war|volume|vol\.|book|act|trial|cohort)\s*$/i

function determinerFor(noun: string, modifier: string | undefined): string {
  if (modifier && /^(current|present)$/i.test(modifier)) return 'the present'
  const lower = noun.toLowerCase()
  if (PLURAL_THESE.includes(lower)) return 'these'
  if (PLURAL_THE.includes(lower)) return 'the'
  return 'this'
}

function ourNounHits(blocks: DocumentBlock[]): Hit[] {
  return findHits(blocks, OUR_NOUN, (match) => {
    const [, our, modifier, noun] = match
    return {
      key: `first_person:our-${noun.toLowerCase()}`,
      suggestion: `${matchCase(our, determinerFor(noun, modifier))} ${noun}`,
    }
  })
}

function pronounHits(blocks: DocumentBlock[], covered: Hit[]): Hit[] {
  return findHits(blocks, PRONOUN, (match, block) => {
    const start = matchStart(match)
    const inPhrase = covered.some((hit) => hit.block.id === block.id && start >= hit.start && start < hit.end)
    if (inPhrase) return null
    if (match[0] === 'I' && ROMAN_NUMERAL_CONTEXT.test(block.text.slice(Math.max(0, start - 20), start))) return null
    return { key: `first_person:pronoun:${match[0].toLowerCase()}`, suggestion: match[0] }
  })
}

export function buildFirstPersonFindings(blocks: DocumentBlock[], _preferences: EditorialPreferences): Finding[] {
  const phraseHits = ourNounHits(blocks)

  const phrases = groupHits(phraseHits).map((group) =>
    findingFromHits(group, {
      category: 'first_person',
      subcategory: 'First-person phrasing',
      explanation:
        'Formal academic writing avoids the first person. Refer to the work itself instead, for example "this study" rather than "our study".',
      severity: 'medium',
      confidence: 0.85,
      details: { kind: 'first_person', pronoun: 'our' },
    }),
  )

  const pronouns = groupHits(pronounHits(blocks, phraseHits)).map((group) => {
    const pronoun = group[0].original
    return findingFromHits(group, {
      category: 'first_person',
      subcategory: `First-person pronoun "${pronoun}"`,
      explanation:
        'First-person pronouns are usually avoided in formal academic writing. Rephrase in the third person or passive voice, for example "We found" → "The results showed". Some journals permit "we", so this is left for your decision.',
      suggestion: null,
      status: 'manual_review',
      severity: 'low',
      confidence: 0.6,
      details: { kind: 'first_person', pronoun: pronoun.toLowerCase() },
    })
  })

  return [...phrases, ...pronouns]
}

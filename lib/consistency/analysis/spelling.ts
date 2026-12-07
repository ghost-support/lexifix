import type { DocumentBlock, EditorialPreferences, Finding, SpellingStandard } from '../types'
import { findHits, findingFromHits, groupHits, matchCase } from './blocks'

const STANDARD_LABEL: Record<SpellingStandard, string> = {
  british: 'British English',
  american: 'American English',
  hybrid_ize: 'Hybrid British English (-ize)',
}

interface RegionalPair {
  british: string
  american: string
  suffixes: string[]
  /** -ise/-ize verbs: the hybrid standard keeps the American -ize stem. */
  izForm: boolean
}

// Suffixes are listed explicitly so that "analysis" and "analyses" (nouns) never match.
const REGIONAL_PAIRS: RegionalPair[] = [
  { british: 'colour', american: 'color', suffixes: ['', 's', 'ed', 'ing'], izForm: false },
  { british: 'behaviour', american: 'behavior', suffixes: ['', 's', 'al'], izForm: false },
  { british: 'centre', american: 'center', suffixes: ['', 's'], izForm: false },
  { british: 'honour', american: 'honor', suffixes: ['', 's', 'able'], izForm: false },
  { british: 'favour', american: 'favor', suffixes: ['', 's', 'able'], izForm: false },
  { british: 'neighbour', american: 'neighbor', suffixes: ['', 's', 'ing'], izForm: false },
  { british: 'travell', american: 'travel', suffixes: ['ed', 'ing', 'er', 'ers'], izForm: false },
  { british: 'modell', american: 'model', suffixes: ['ed', 'ing', 'er', 'ers'], izForm: false },
  { british: 'organis', american: 'organiz', suffixes: ['e', 'es', 'ed', 'ing', 'ation', 'ations'], izForm: true },
  { british: 'recognis', american: 'recogniz', suffixes: ['e', 'es', 'ed', 'ing', 'ation', 'ations'], izForm: true },
  { british: 'realis', american: 'realiz', suffixes: ['e', 'es', 'ed', 'ing', 'ation', 'ations'], izForm: true },
  { british: 'summaris', american: 'summariz', suffixes: ['e', 'es', 'ed', 'ing', 'ation', 'ations'], izForm: true },
  { british: 'prioritis', american: 'prioritiz', suffixes: ['e', 'es', 'ed', 'ing', 'ation'], izForm: true },
  { british: 'categoris', american: 'categoriz', suffixes: ['e', 'es', 'ed', 'ing', 'ation'], izForm: true },
  { british: 'socialis', american: 'socializ', suffixes: ['e', 'es', 'ed', 'ing', 'ation', 'ations'], izForm: true },
  { british: 'normalis', american: 'normaliz', suffixes: ['e', 'es', 'ed', 'ing', 'ation', 'ations'], izForm: true },
  { british: 'standardis', american: 'standardiz', suffixes: ['e', 'es', 'ed', 'ing', 'ation', 'ations'], izForm: true },
  { british: 'utilis', american: 'utiliz', suffixes: ['e', 'es', 'ed', 'ing', 'ation', 'ations'], izForm: true },
  { british: 'emphasis', american: 'emphasiz', suffixes: ['e', 'ed', 'ing'], izForm: true },
  { british: 'analys', american: 'analyz', suffixes: ['e', 'ed', 'ing'], izForm: true },
]

const MISSPELLINGS: Record<string, string> = {
  recieve: 'receive',
  accomodate: 'accommodate',
  neccessary: 'necessary',
  untill: 'until',
  occured: 'occurred',
  definately: 'definitely',
  seperate: 'separate',
  occurence: 'occurrence',
  existance: 'existence',
  begining: 'beginning',
  comittee: 'committee',
  enviroment: 'environment',
  goverment: 'government',
  independant: 'independent',
  recomend: 'recommend',
  succesful: 'successful',
  wierd: 'weird',
  tommorow: 'tomorrow',
  acheive: 'achieve',
  calender: 'calendar',
  publically: 'publicly',
  thier: 'their',
  teh: 'the',
  adress: 'address',
  becuase: 'because',
  consistant: 'consistent',
  paralell: 'parallel',
  sucess: 'success',
  occassion: 'occasion',
  profesional: 'professional',
  rythm: 'rhythm',
}

const MISSPELLING_PATTERN = new RegExp(`\\b(${Object.keys(MISSPELLINGS).join('|')})\\b`, 'gi')

const LESS_WITH_COUNTABLE_NOUN =
  /\bless (errors|mistakes|issues|problems|participants|studies|items|words|papers|examples|cases|teachers|students|pages|tasks|questions|steps)\b/gi

function targetStem(pair: RegionalPair, standard: SpellingStandard): string {
  if (standard === 'american') return pair.american
  if (standard === 'british') return pair.british
  return pair.izForm ? pair.american : pair.british
}

function regionalPattern({ british, american, suffixes }: RegionalPair): RegExp {
  return new RegExp(`\\b(${british}|${american})(${suffixes.join('|')})\\b`, 'gi')
}

function buildRegionalFindings(blocks: DocumentBlock[], standard: SpellingStandard): Finding[] {
  const hits = REGIONAL_PAIRS.flatMap((pair) => {
    const target = targetStem(pair, standard)
    return findHits(blocks, regionalPattern(pair), (match) => {
      if (match[1].toLowerCase() === target) return null
      const word = match[0].toLowerCase()
      return {
        key: `spelling:regional:${word}`,
        suggestion: matchCase(match[0], `${target}${match[2].toLowerCase()}`),
      }
    })
  })

  return groupHits(hits).map((group) =>
    findingFromHits(group, {
      category: 'spelling',
      subcategory: 'Regional spelling',
      explanation: `Your standard is ${STANDARD_LABEL[standard]}, so "${group[0].suggestion}" is expected. Words inside quotations are left unchanged.`,
      severity: 'medium',
      confidence: 0.95,
      details: { kind: 'spelling', variety: 'regional', issueType: 'regional variant' },
    }),
  )
}

function buildMisspellingFindings(blocks: DocumentBlock[]): Finding[] {
  const hits = findHits(blocks, MISSPELLING_PATTERN, (match) => {
    const wrong = match[1].toLowerCase()
    return { key: `spelling:misspelling:${wrong}`, suggestion: matchCase(match[0], MISSPELLINGS[wrong]) }
  })

  return groupHits(hits).map((group) => {
    const wrong = group[0].original.toLowerCase()
    return findingFromHits(group, {
      category: 'spelling',
      subcategory: 'General spelling',
      explanation: `"${wrong}" is a misspelling. The standard spelling is "${MISSPELLINGS[wrong]}".`,
      severity: 'high',
      confidence: 0.98,
      details: { kind: 'spelling', variety: 'general', issueType: 'misspelling' },
    })
  })
}

function buildWordFormFindings(blocks: DocumentBlock[]): Finding[] {
  const hits = findHits(blocks, LESS_WITH_COUNTABLE_NOUN, (match) => ({
    key: 'spelling:word-form:less',
    suggestion: matchCase(match[0], `fewer ${match[1].toLowerCase()}`),
  }))

  return groupHits(hits).map((group) =>
    findingFromHits(group, {
      category: 'spelling',
      subcategory: 'Word form',
      explanation: 'Countable nouns take "fewer", not "less".',
      severity: 'medium',
      confidence: 0.9,
      details: { kind: 'spelling', variety: 'general', issueType: 'incorrect word form' },
    }),
  )
}

export function buildSpellingFindings(blocks: DocumentBlock[], preferences: EditorialPreferences): Finding[] {
  return [
    ...buildRegionalFindings(blocks, preferences.spelling),
    ...buildMisspellingFindings(blocks),
    ...buildWordFormFindings(blocks),
  ]
}

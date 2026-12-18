import type { DocumentBlock, EditorialPreferences, Finding, SpellingStandard } from '../types'
import { possibleTypo, variants } from './dictionary'
import { findHits, findingFromHits, groupHits, matchCase } from './blocks'

const STANDARD_LABEL: Record<SpellingStandard, string> = {
  british: 'British English',
  american: 'American English',
  hybrid_ize: 'Hybrid British English (-ize)',
}

const MISSPELLINGS: Record<string, string> = {
  accomodation: 'accommodation',
  accomodations: 'accommodations',
  neccessery: 'necessary',
  necesary: 'necessary',
  mispell: 'misspell',
  mispelled: 'misspelled',
  misspelted: 'misspelled',
  speling: 'spelling',
  langauge: 'language',
  grammer: 'grammar',
  alot: 'a lot',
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

const WORD = /(?<![\p{L}\p{N}_])[a-z]+(?![\p{L}\p{N}_])/giu

function buildRegionalFindings(blocks: DocumentBlock[], standard: SpellingStandard): Finding[] {
  const hits = findHits(blocks, WORD, ([source]) => {
    const word = source.toLowerCase()
    const pair = variants.get(word)
    if (!pair) return null
    const target = standard === 'american' || (standard === 'hybrid_ize' && pair.ize) ? pair.us : pair.uk
    if (word === target) return null
    return { key: `spelling:regional:${word}`, suggestion: matchCase(source, target) }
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

function buildDictionaryFindings(blocks: DocumentBlock[]): Finding[] {
  const cache = new Map<string, string | null>()
  const hits = findHits(blocks, WORD, ([source]) => {
    const word = source.toLowerCase()
    if (word in MISSPELLINGS || source !== word || word.length < 5) return null
    if (!cache.has(word)) cache.set(word, possibleTypo(word))
    const suggestion = cache.get(word)
    return suggestion ? { key: `spelling:possible:${word}`, suggestion } : null
  })
  return groupHits(hits).map((group) => findingFromHits(group, {
    category: 'spelling',
    subcategory: 'Possible misspelling',
    explanation: 'This word is one edit away from a common English word. Check technical terms before accepting.',
    severity: 'low',
    confidence: 0.7,
    details: { kind: 'spelling', variety: 'general', issueType: 'possible typo' },
  }))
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
    ...buildDictionaryFindings(blocks),
    ...buildWordFormFindings(blocks),
  ]
}

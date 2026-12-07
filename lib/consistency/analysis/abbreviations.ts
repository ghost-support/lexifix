import type { DocumentBlock, Finding } from '../types'
import { escapeRegex, findHits, findingFromHits, groupHits, matchStart, type Hit } from './blocks'

const ABSTRACT_MIN_OCCURRENCES = 2
const MAIN_TEXT_MIN_OCCURRENCES = 3
const THRESHOLD_RULE = `Abstract: ${ABSTRACT_MIN_OCCURRENCES} occurrences, or main text: ${MAIN_TEXT_MIN_OCCURRENCES} occurrences`

const INITIAL_STOPWORDS = new Set(['a', 'an', 'and', 'by', 'for', 'in', 'of', 'on', 'the', 'to', 'with'])
const WIDELY_KNOWN = new Set(['AI', 'APA', 'CEO', 'DOI', 'EU', 'ID', 'ORCID', 'OK', 'PDF', 'TV', 'UK', 'UN', 'US', 'USA'])

// "Expanded term (ABBR)": one to five words before the abbreviation in parentheses.
const DEFINITION_PATTERN = /((?:[A-Za-z][A-Za-z-]*\s){1,5}[A-Za-z][A-Za-z-]*) \(([A-Z]{2,6})\)/g

interface Definition {
  abbreviation: string
  expansion: string
  block: DocumentBlock
  start: number
  end: number
}

interface Occurrences {
  abstract: number
  main: number
}

/** The shortest run of words whose initials spell the abbreviation. */
function expansionFor(candidate: string, abbreviation: string): { text: string; offset: number } | null {
  const words = [...candidate.matchAll(/\S+/g)]
  for (let count = 1; count <= Math.min(words.length, 6); count++) {
    const tail = words.slice(words.length - count)
    const initials = tail
      .filter((word) => !INITIAL_STOPWORDS.has(word[0].toLowerCase()))
      .map((word) => word[0].charAt(0).toUpperCase())
      .join('')
    if (initials === abbreviation) {
      const offset = matchStart(words[words.length - count])
      return { text: candidate.slice(offset), offset }
    }
  }
  return null
}

function findDefinitions(blocks: DocumentBlock[]): Map<string, Definition> {
  const definitions = new Map<string, Definition>()
  for (const block of blocks) {
    for (const match of block.text.matchAll(DEFINITION_PATTERN)) {
      const abbreviation = match[2]
      if (definitions.has(abbreviation)) continue

      const expansion = expansionFor(match[1], abbreviation)
      if (!expansion) continue

      const matchBegin = matchStart(match)
      definitions.set(abbreviation, {
        abbreviation,
        expansion: expansion.text,
        block,
        start: matchBegin + expansion.offset,
        end: matchBegin + match[0].length,
      })
    }
  }
  return definitions
}

/** The abstract runs from its heading to the keywords line or the first numbered section. */
function abstractBlockIds(blocks: DocumentBlock[]): Set<string> {
  const ids = new Set<string>()
  const heading = blocks.findIndex((block) => /^abstract$/i.test(block.text.trim()))
  if (heading === -1) return ids

  for (let i = heading + 1; i < blocks.length; i++) {
    const text = blocks[i].text.trim()
    if (/^keywords?:/i.test(text) || /^\d+(?:\.\d+)*\.?\s+[A-Z]/.test(text)) break
    ids.add(blocks[i].id)
  }
  return ids
}

function countOccurrences(blocks: DocumentBlock[], pattern: RegExp, abstractIds: Set<string>): Occurrences {
  const counts: Occurrences = { abstract: 0, main: 0 }
  for (const block of blocks) {
    const count = [...block.text.matchAll(pattern)].length
    if (abstractIds.has(block.id)) counts.abstract += count
    else counts.main += count
  }
  return counts
}

function belowThresholdFindings(
  blocks: DocumentBlock[],
  definitions: Map<string, Definition>,
  abstractIds: Set<string>,
): Finding[] {
  return [...definitions.values()].flatMap((definition) => {
    const counts = countOccurrences(blocks, new RegExp(`\\b${escapeRegex(definition.expansion)}\\b`, 'gi'), abstractIds)
    if (counts.abstract >= ABSTRACT_MIN_OCCURRENCES || counts.main >= MAIN_TEXT_MIN_OCCURRENCES) return []

    const key = `abbreviation:below-threshold:${definition.abbreviation}`
    const definitionHit: Hit = {
      key,
      original: definition.block.text.slice(definition.start, definition.end),
      suggestion: definition.expansion,
      block: definition.block,
      start: definition.start,
      end: definition.end,
    }
    const usageHits = findHits(blocks, new RegExp(`\\b${definition.abbreviation}\\b`, 'g'), (match, block) => {
      const index = matchStart(match)
      const insideDefinition =
        block.id === definition.block.id && index >= definition.start && index < definition.end
      return insideDefinition ? null : { key, suggestion: definition.expansion }
    })

    return [
      findingFromHits([definitionHit, ...usageHits], {
        category: 'abbreviation',
        subcategory: 'Below frequency threshold',
        explanation: `"${definition.expansion}" appears ${counts.abstract} time(s) in the abstract and ${counts.main} in the main text, below the threshold (${THRESHOLD_RULE}). Use the full term instead of the abbreviation.`,
        severity: 'medium',
        confidence: 0.85,
        details: {
          kind: 'abbreviation',
          abbreviation: definition.abbreviation,
          expandedTerm: definition.expansion,
          issueType: 'below_threshold',
          abstractCount: counts.abstract,
          mainTextCount: counts.main,
          thresholdRule: THRESHOLD_RULE,
        },
      }),
    ]
  })
}

function undefinedAbbreviationFindings(blocks: DocumentBlock[], definitions: Map<string, Definition>): Finding[] {
  const hits = findHits(blocks, /\b([A-Z]{2,6})\b/g, (match) => {
    const abbreviation = match[1]
    if (definitions.has(abbreviation) || WIDELY_KNOWN.has(abbreviation)) return null
    return { key: `abbreviation:undefined:${abbreviation}`, suggestion: match[0] }
  })

  return groupHits(hits)
    .filter((group) => group.length >= 2)
    .map((group) => {
      const abbreviation = group[0].original
      return findingFromHits(group, {
        category: 'abbreviation',
        subcategory: 'Undefined abbreviation',
        explanation: `"${abbreviation}" is used ${group.length} times but is never defined. Spell it out at first use, or give the full term followed by the abbreviation in parentheses.`,
        suggestion: null,
        status: 'manual_review',
        severity: 'medium',
        confidence: 0.7,
        details: {
          kind: 'abbreviation',
          abbreviation,
          expandedTerm: '',
          issueType: 'undefined',
          abstractCount: 0,
          mainTextCount: group.length,
          thresholdRule: 'Abbreviations are defined at first use',
        },
      })
    })
}

export function buildAbbreviationFindings(blocks: DocumentBlock[]): Finding[] {
  const definitions = findDefinitions(blocks)
  const abstractIds = abstractBlockIds(blocks)
  return [
    ...belowThresholdFindings(blocks, definitions, abstractIds),
    ...undefinedAbbreviationFindings(blocks, definitions),
  ]
}

import type { DocumentBlock, Finding } from '../types'
import { escapeRegex, findingFromHits, isInsideRanges, matchStart, protectedRanges, type Hit } from './blocks'

type Section = 'abstract' | 'main'
type Definition = { abbreviation: string; expansion: string; referenceOnly: boolean }
type Occurrence = { block: DocumentBlock; start: number; end: number; form: 'abbreviation' | 'expansion' | 'definition' | 'reverse-definition' }

const STOPWORDS = new Set(['a', 'an', 'and', 'by', 'for', 'in', 'of', 'on', 'the', 'to', 'with'])
const TERM = '[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*'
const ABBREVIATION = '[A-Za-z][A-Za-z0-9]*(?:-[A-Za-z0-9]+)*'
const DEFINITION_PATTERN = new RegExp(`((?:${TERM}\\s+){1,9}${TERM})\\s+\\((${ABBREVIATION})\\)`, 'g')
const REVERSE_DEFINITION_PATTERN = new RegExp(`\\b(${ABBREVIATION})\\s*\\(((?:${TERM}\\s+){1,9}${TERM})\\)`, 'g')
const DISCOVERY_PATTERN = /\b(?:[A-Z]{1,10}\d+[A-Z0-9]*|[A-Z]{2,10}(?:-\d+[A-Z]?)?|[A-Z][a-z]+[A-Z][A-Za-z]*\d+[A-Za-z0-9]*)\b/g
export const REFERENCES_HEADING = /^(?:\d+(?:\.\d+)*\.?\s+)?(?:references|bibliography|works cited)\s*:?$/i
const THRESHOLD_RULE = 'Abstract: 2 occurrences; main text: 3 occurrences'
const MAIN_HEADING = /^(?:\d+(?:\.\d+)*\.?\s+)?(?:introduction|background|methods?|materials and methods|methodology|results|discussion|conclusions?|references|bibliography)\s*:?$/i
const CAPTION = /^(?:fig(?:ure)?|table)\s*\d+[\s.:–—-]/i

function expansionFor(candidate: string, abbreviation: string): string | null {
  const words = [...candidate.matchAll(/\S+/g)]
  for (let count = 1; count <= words.length; count++) {
    const tail = words.slice(-count)
    const parts = tail.flatMap((word) => word[0].split('-'))
    const target = abbreviation.replace(/-/g, '').toLowerCase()
    // Some names include connecting words in their initials (IoT, USA),
    // while others leave them out (Department of Health, DH).
    for (const tokens of [parts, parts.filter((part) => !STOPWORDS.has(part.toLowerCase()))]) {
      const initials = tokens.map((part) => /^\d+$/.test(part) ? part : part[0]).join('')
      if (initials.toLowerCase() === target) return candidate.slice(matchStart(tail[0]))
    }
  }
  return null
}

function isReference(block: DocumentBlock): boolean {
  return block.context?.kind === 'table' || block.context?.kind === 'caption' || CAPTION.test(block.text.trim())
}

function sectionBlocks(blocks: DocumentBlock[]): Record<Section, Array<{ block: DocumentBlock; offset: number }>> {
  const sections: Record<Section, Array<{ block: DocumentBlock; offset: number }>> = { abstract: [], main: [] }
  const abstractIndex = blocks.findIndex((block) => !isReference(block) && /^abstract(?:\s*[:：]|\s*$)/i.test(block.text.trim()))
  let section: Section = abstractIndex < 0 ? 'main' : 'abstract'
  let inKeywordList = false
  let abstractLevel: number | undefined
  for (let index = 0; index < blocks.length; index++) {
    const block = blocks[index]
    if (abstractIndex >= 0 && index < abstractIndex) continue
    if (isReference(block)) continue
    const text = block.text.trim()
    if (REFERENCES_HEADING.test(text)) break
    if (index === abstractIndex) {
      abstractLevel = block.context?.headingLevel
      const inline = block.text.match(/^\s*abstract\s*[:：]\s*/i)
      if (inline && inline[0].length < block.text.length) sections.abstract.push({ block, offset: inline[0].length })
      continue
    }
    if (/^keywords?(?:\s*[:：]|\s*$)/i.test(text)) {
      section = 'main'
      inKeywordList = /^keywords?\s*$/i.test(text)
      continue
    }
    const mainHeading = MAIN_HEADING.test(text) || /^\d+(?:\.\d+)*\.?\s+[A-Z]/.test(text) ||
      (block.context?.kind === 'heading' && block.context.headingLevel !== undefined && (abstractLevel === undefined || block.context.headingLevel <= abstractLevel))
    if ((section === 'abstract' || inKeywordList) && mainHeading) {
      section = 'main'
      inKeywordList = false
      continue
    }
    if (inKeywordList || MAIN_HEADING.test(text) || block.context?.kind === 'heading') continue
    sections[section].push({ block, offset: 0 })
  }
  return sections
}

function definitionsIn(blocks: DocumentBlock[]): Map<string, Definition[]> {
  const definitions = new Map<string, Definition[]>()
  for (const block of blocks) {
    if (REFERENCES_HEADING.test(block.text.trim())) break
    const quotes = protectedRanges(block)
    const addDefinition = (abbreviation: string, candidate: string, reverse: boolean) => {
      if (!/^(?=(?:.*[A-Z]){2}|.*[A-Z].*\d)[A-Za-z0-9-]{2,20}$/.test(abbreviation)) return
      const expansion = expansionFor(candidate, abbreviation)
      if (!expansion || (reverse && expansion.toLowerCase() !== candidate.toLowerCase())) return
      const definitionsForTerm = definitions.get(abbreviation) ?? []
      definitionsForTerm.push({ abbreviation, expansion, referenceOnly: isReference(block) })
      definitions.set(abbreviation, definitionsForTerm)
    }
    for (const match of block.text.matchAll(DEFINITION_PATTERN)) {
      if (!isInsideRanges(quotes, matchStart(match))) addDefinition(match[2], match[1], false)
    }
    for (const match of block.text.matchAll(REVERSE_DEFINITION_PATTERN)) {
      if (!isInsideRanges(quotes, matchStart(match))) addDefinition(match[1], match[2], true)
    }
  }
  return definitions
}

function occurrencesIn(entries: Array<{ block: DocumentBlock; offset: number }>, abbreviation: string, expansion?: string): Occurrence[] {
  const occurrences: Occurrence[] = []
  const abbreviationPattern = new RegExp(`\\b${escapeRegex(abbreviation)}\\b`, 'g')
  const expansionPattern = expansion ? new RegExp(`\\b${escapeRegex(expansion)}\\b`, 'gi') : null
  for (const { block, offset } of entries) {
    const quotes = protectedRanges(block)
    const local: Occurrence[] = []
    if (expansionPattern && expansion) {
      const reversePattern = new RegExp(`\\b${escapeRegex(abbreviation)}\\s*\\(\\s*${escapeRegex(expansion)}\\s*\\)`, 'gi')
      for (const match of block.text.matchAll(reversePattern)) {
        const start = matchStart(match)
        if (start < offset || isInsideRanges(quotes, start)) continue
        local.push({ block, start, end: start + match[0].length, form: 'reverse-definition' })
      }
      for (const match of block.text.matchAll(expansionPattern)) {
        const start = matchStart(match)
        if (start < offset || isInsideRanges(quotes, start) || local.some((item) => start >= item.start && start < item.end)) continue
        let end = start + match[0].length
        const suffix = block.text.slice(end).match(new RegExp(`^\\s*\\(${escapeRegex(abbreviation)}\\)`))
        if (suffix) end += suffix[0].length
        local.push({ block, start, end, form: suffix ? 'definition' : 'expansion' })
      }
    }
    for (const match of block.text.matchAll(abbreviationPattern)) {
      const start = matchStart(match)
      if (start < offset || isInsideRanges(quotes, start) || local.some((item) => start >= item.start && start < item.end)) continue
      local.push({ block, start, end: start + match[0].length, form: 'abbreviation' })
    }
    occurrences.push(...local.sort((a, b) => a.start - b.start))
  }
  return occurrences
}

function hit(occurrence: Occurrence, key: string, suggestion: string): Hit {
  return { key, block: occurrence.block, start: occurrence.start, end: occurrence.end,
    original: occurrence.block.text.slice(occurrence.start, occurrence.end), suggestion }
}

export function buildAbbreviationFindings(blocks: DocumentBlock[]): Finding[] {
  const sections = sectionBlocks(blocks)
  const definitions = definitionsIn(blocks)
  const abbreviations = new Set(definitions.keys())
  for (const section of ['abstract', 'main'] as const) {
    for (const { block, offset } of sections[section]) {
      const quotes = protectedRanges(block)
      for (const match of block.text.matchAll(DISCOVERY_PATTERN)) {
        if (/^[A-Z]\d+$/.test(match[0]) && !definitions.has(match[0])) continue
        if (matchStart(match) >= offset && !isInsideRanges(quotes, matchStart(match))) abbreviations.add(match[0])
      }
    }
  }

  const findings: Finding[] = []
  for (const abbreviation of abbreviations) {
    for (const section of ['abstract', 'main'] as const) {
      const available = definitions.get(abbreviation) ?? []
      const manuscriptDefinitions = available.filter((definition) => !definition.referenceOnly)
      const sources = manuscriptDefinitions.length ? manuscriptDefinitions : section === 'main' ? available : []
      const expansions = [...new Map(sources.map((source) => [source.expansion.toLowerCase(), source.expansion])).values()]
      const expansion = expansions.length === 1 ? expansions[0] : undefined
      const occurrences = occurrencesIn(sections[section], abbreviation, expansion)
      if (!occurrences.length) continue
      const counts = expansion ? {
        abstract: occurrencesIn(sections.abstract, abbreviation, expansion).length,
        main: occurrencesIn(sections.main, abbreviation, expansion).length,
      } : { abstract: occurrencesIn(sections.abstract, abbreviation).length, main: occurrencesIn(sections.main, abbreviation).length }
      const sectionName = section === 'abstract' ? 'abstract' : 'main text'
      const threshold = section === 'abstract' ? 2 : 3
      const details = { kind: 'abbreviation' as const, abbreviation, expandedTerm: expansion ?? '',
        abstractCount: counts.abstract, mainTextCount: counts.main, thresholdRule: THRESHOLD_RULE }

      if (!expansion) {
        const ambiguous = expansions.length > 1
        findings.push(findingFromHits(occurrences.map((occurrence) => hit(occurrence, `abbreviation:${section}:${ambiguous ? 'ambiguous' : 'undefined'}:${abbreviation}`, abbreviation)), {
          category: 'abbreviation', subcategory: ambiguous ? 'Conflicting abbreviation definitions' : 'Unknown abbreviation expansion',
          explanation: ambiguous
            ? `"${abbreviation}" has conflicting expansions. Review its meaning in the ${sectionName} before standardising it.`
            : `The expansion of "${abbreviation}" could not be determined. In the ${sectionName}, ${occurrences.length < threshold ? 'use the full term without an abbreviation' : 'define it at its first occurrence'}; review manually.`,
          suggestion: null, status: 'manual_review', severity: 'medium', confidence: 0.7,
          details: { ...details, issueType: ambiguous ? 'ambiguous_definition' : 'undefined' },
        }))
        continue
      }

      if (occurrences.length < threshold) {
        const replaceable = occurrences.filter((occurrence) => occurrence.form !== 'expansion')
        for (const form of ['definition', 'reverse-definition', 'abbreviation'] as const) {
          const matching = replaceable.filter((occurrence) => occurrence.form === form)
          if (!matching.length) continue
          const key = `abbreviation:${section}:below-threshold:${abbreviation}:${form}`
          findings.push(findingFromHits(matching.map((occurrence) => hit(occurrence, key,
            occurrence.form === 'definition' ? occurrence.block.text.slice(occurrence.start, occurrence.end).replace(/\s*\([^()]+\)$/, '') : expansion)), {
            category: 'abbreviation', subcategory: 'Below frequency threshold',
            explanation: `"${abbreviation}" occurs ${occurrences.length} time(s) in the ${sectionName}, below the threshold of ${threshold}. Use the full term without the abbreviation in this section.`,
            severity: 'medium', confidence: 0.85, details: { ...details, issueType: 'below_threshold' },
          }))
        }
      } else if (occurrences[0].form !== 'definition') {
        const first = occurrences[0]
        const original = first.block.text.slice(first.start, first.end)
        const suggestion = first.form === 'expansion' ? `${original} (${abbreviation})` : `${expansion} (${abbreviation})`
        findings.push(findingFromHits([hit(first, `abbreviation:${section}:first-definition:${abbreviation}`, suggestion)], {
          category: 'abbreviation', subcategory: 'Define at first occurrence',
          explanation: `"${abbreviation}" occurs ${occurrences.length} times in the ${sectionName}. Define it as the full term followed by the abbreviation at its first occurrence in this section.`,
          severity: 'medium', confidence: 0.85, details: { ...details, issueType: 'missing_first_definition' },
        }))
      } else {
        const repeats = occurrences.slice(1).filter((item) => item.form === 'definition' || item.form === 'reverse-definition')
        if (!repeats.length) continue
        const key = `abbreviation:${section}:repeated:${abbreviation}`
        findings.push(findingFromHits(repeats.map((item) => hit(item, key, abbreviation)), {
          category: 'abbreviation', subcategory: 'Repeated definition',
          explanation: `"${abbreviation}" is already defined in the ${sectionName}. Use the abbreviation alone here.`,
          severity: 'low', confidence: 0.9, details: { ...details, issueType: 'repeated_definition' },
        }))
      }
    }
  }
  return findings
}

import { BLOCK_BY_ID, SECTION_TITLES, getParagraphNumber } from './demo/manuscript'
import { CATEGORY_BY_ID } from './categories'
import { STATUS_LABEL, occurrenceCount } from './metrics'
import type { Finding } from './types'

const CSV_COLUMNS = [
  'dataset',
  'category',
  'subcategory',
  'original',
  'suggestion',
  'explanation',
  'location',
  'occurrences',
  'review_status',
  'confidence',
  'severity',
  'source_url',
] as const

/** Prevents spreadsheet applications from evaluating text as a formula. */
function guardFormula(value: string): string {
  return /^[=+\-@\t\r]/.test(value) ? `'${value}` : value
}

function csvCell(value: string | number | null): string {
  const text = guardFormula(value === null ? '' : String(value))
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

export function describeLocations(finding: Finding): string {
  return finding.locations
    .map((location) => {
      const block = BLOCK_BY_ID[location.blockId]
      const section = SECTION_TITLES[block.sectionId]
      const paragraph = block.kind === 'paragraph' ? ` (paragraph ${getParagraphNumber(block.id)})` : ''
      return `${section}${paragraph}`
    })
    .join('; ')
}

export function sourceUrlFor(finding: Finding): string | null {
  return finding.details.kind === 'proper_noun' ? finding.details.sourceUrl : null
}

export function buildFindingsCsv(findings: Finding[]): string {
  const rows = findings.map((finding) => [
    'Demonstration data',
    CATEGORY_BY_ID[finding.category].label,
    finding.subcategory,
    finding.original,
    finding.suggestion ?? '',
    finding.explanation,
    describeLocations(finding),
    occurrenceCount(finding),
    STATUS_LABEL[finding.status],
    `${Math.round(finding.confidence * 100)}%`,
    finding.severity,
    sourceUrlFor(finding) ?? '',
  ])

  return [CSV_COLUMNS.join(','), ...rows.map((row) => row.map(csvCell).join(','))].join('\r\n')
}

export function downloadFile(fileName: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: `${mimeType};charset=utf-8` })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = fileName
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(url)
}

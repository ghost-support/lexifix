import { isBulkAcceptable } from './decisions'
import { CATEGORIES } from './categories'
import type { CategoryId, Finding, FindingStatus } from './types'

export const FINDING_STATUSES: FindingStatus[] = ['pending', 'accepted', 'rejected', 'ignored', 'manual_review']

export const STATUS_LABEL: Record<FindingStatus, string> = {
  pending: 'Pending',
  accepted: 'Accepted',
  rejected: 'Rejected',
  ignored: 'Ignored',
  manual_review: 'Manual review',
}

export function occurrenceCount(finding: Finding): number {
  return finding.locations.length
}

export function countByStatus(findings: Finding[]): Record<FindingStatus, number> {
  const counts: Record<FindingStatus, number> = { pending: 0, accepted: 0, rejected: 0, ignored: 0, manual_review: 0 }
  for (const finding of findings) counts[finding.status] += 1
  return counts
}

export interface CategoryStats {
  id: CategoryId
  findings: number
  occurrences: number
  statusCounts: Record<FindingStatus, number>
  eligible: number
  bulkAccepted: number
  resolved: number
}

export function categoryStats(findings: Finding[]): CategoryStats[] {
  return CATEGORIES.map((category) => {
    const inCategory = findings.filter((finding) => finding.category === category.id)
    const statusCounts = countByStatus(inCategory)
    return {
      id: category.id,
      findings: inCategory.length,
      occurrences: inCategory.reduce((sum, finding) => sum + occurrenceCount(finding), 0),
      statusCounts,
      eligible: inCategory.filter(isBulkAcceptable).length,
      bulkAccepted: inCategory.filter((finding) => finding.acceptance?.source === 'category').length,
      resolved: statusCounts.accepted + statusCounts.rejected + statusCounts.ignored,
    }
  })
}

const SEVERITY_WEIGHT: Record<Finding['severity'], number> = { low: 0.5, medium: 1, high: 2 }

/**
 * Editorial consistency score: 100 minus the weighted density of open findings
 * (pending or awaiting manual review) per 1,000 words. This measures consistency
 * only, not general writing or grammar quality.
 */
export function consistencyScore(findings: Finding[], wordCount: number): number {
  const open = findings.filter((finding) => finding.status === 'pending' || finding.status === 'manual_review')
  const weighted = open.reduce(
    (sum, finding) => sum + SEVERITY_WEIGHT[finding.severity] * occurrenceCount(finding),
    0,
  )
  const per1000Words = weighted / Math.max(wordCount, 1) * 1000
  return Math.max(0, Math.min(100, Math.round(100 - per1000Words * 0.5)))
}

export function matchesSearch(finding: Finding, query: string): boolean {
  const needle = query.trim().toLowerCase()
  if (!needle) return true
  return [finding.original, finding.suggestion ?? '', finding.subcategory, finding.explanation]
    .join(' ')
    .toLowerCase()
    .includes(needle)
}

export type ReviewFilter = 'all' | FindingStatus

export function matchesFilter(finding: Finding, filter: ReviewFilter): boolean {
  return filter === 'all' || finding.status === filter
}

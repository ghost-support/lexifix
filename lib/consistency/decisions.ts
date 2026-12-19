import type { CategoryId, Finding, FindingStatus } from './types'

/** Entities are only bulk-accepted once verified; identified entities need a review first. */
export function isBulkAcceptable(finding: Finding): boolean {
  if (finding.status !== 'pending' || !finding.suggestion) return false
  if (finding.details.kind === 'spelling' && finding.details.issueType === 'possible typo') return false
  if (finding.details.kind === 'ai') return false
  if (finding.details.kind === 'proper_noun') return finding.details.verification === 'verified'
  return true
}

export function decide(finding: Finding, status: FindingStatus, source: 'category' | 'individual' = 'individual'): Finding {
  if (finding.status === status || (status === 'accepted' && !finding.suggestion)) return finding
  return {
    ...finding,
    status,
    acceptance: status === 'accepted' ? { source, previous: finding.status } : undefined,
  }
}

export function undoAcceptance(finding: Finding): Finding {
  return finding.acceptance ? decide(finding, finding.acceptance.previous) : finding
}

export function categoryDecision(findings: Finding[], category: CategoryId, undo: boolean): Finding[] {
  return findings.map((finding) => {
    if (finding.category !== category) return finding
    if (undo) return finding.acceptance?.source === 'category' ? undoAcceptance(finding) : finding
    return isBulkAcceptable(finding) ? decide(finding, 'accepted', 'category') : finding
  })
}

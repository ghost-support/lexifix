'use client'

import { useEffect, useRef, useState } from 'react'
import { CATEGORIES } from '@/lib/consistency/categories'
import { Button } from '@/components/ui/button'
import { buildFindingsCsv, downloadFile } from '@/lib/consistency/export'
import {
  FINDING_STATUSES,
  matchesFilter,
  matchesSearch,
  STATUS_LABEL,
  consistencyScore,
  type ReviewFilter,
} from '@/lib/consistency/metrics'
import { setActiveTarget, setFindingStatus, useSession } from '@/lib/consistency/store'
import type { AnalysisResult } from '@/lib/consistency/types'
import { CorrectedDocxDownload } from './corrected-docx-download'
import { FindingDetail } from './finding-detail'
import { FindingsList } from './findings-list'
import { ManuscriptPreview } from './manuscript-preview'
import { ReviewSummary } from './review-summary'

const fieldClassName =
  'h-9 w-full rounded-lg border border-input bg-background px-2.5 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50'

export function ReviewWorkspace({ result }: { result: AnalysisResult }) {
  const [filter, setFilter] = useState<ReviewFilter>('all')
  const [category, setCategory] = useState('')
  const [query, setQuery] = useState('')
  const { activeTarget, document: manuscript } = useSession()

  const selected = result.findings.find((finding) => finding.id === activeTarget?.findingId) ?? null
  const visibleFindings = result.findings.filter(
    (finding) => (!category || finding.category === category) && matchesFilter(finding, filter) && matchesSearch(finding, query),
  )
  const score = consistencyScore(result.findings, result.analyzedWordCount)
  const selectedIndex = visibleFindings.findIndex((finding) => finding.id === selected?.id)

  const review = useRef<HTMLDivElement>(null)

  function navigate(direction: 1 | -1) {
    if (!visibleFindings.length) return
    // A decision can remove the active item from a filtered list. Continue
    // from its original position instead of jumping back to the first row.
    const visible = new Set(visibleFindings)
    const all = result.findings
    const current = selected ? all.indexOf(selected) : direction === 1 ? -1 : 0
    for (let offset = 1; offset <= all.length; offset++) {
      const next = all[(current + direction * offset + all.length) % all.length]
      if (!visible.has(next)) continue
      void setActiveTarget({ findingId: next.id, locationIndex: 0 })
      return
    }
  }

  useEffect(() => {
    function handleKey(event: KeyboardEvent) {
      if (event.defaultPrevented || event.isComposing || event.altKey || event.metaKey || event.shiftKey) return
      const target = event.target
      if (!(target instanceof HTMLElement) || target.isContentEditable ||
        target.closest('input, textarea, select, [role="textbox"], [role="dialog"]')) return
      if (event.ctrlKey && (event.key === 'ArrowRight' || event.key === 'ArrowLeft')) {
        if (!visibleFindings.length) return
        event.preventDefault()
        review.current?.focus({ preventScroll: true })
        navigate(event.key === 'ArrowRight' ? 1 : -1)
        return
      }
      if (event.ctrlKey || !selected || selectedIndex < 0 || event.repeat) return
      if (target !== document.body && !review.current?.contains(target)) return
      if (target.closest('button, a, [role="button"]')) return
      if (event.key !== 'Enter' && event.key !== 'Delete') return
      event.preventDefault()
      if (event.key === 'Enter' && !selected.suggestion) return
      void setFindingStatus([selected.id], event.key === 'Enter' ? 'accepted' : 'rejected')
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  })

  function exportCsv() {
    const documentName = manuscript?.fileName ?? 'Uploaded manuscript'
    const csv = buildFindingsCsv(result.findings, result.blocks, documentName)
    downloadFile('manuscript-consistency-findings.csv', csv, 'text/csv')
  }

  return (
    <div className="flex flex-col gap-6">
      <p role={result.aiReview.status === 'failed' ? 'alert' : 'status'} className="rounded-lg border bg-card p-4 text-sm text-foreground">
        {result.aiReview.status === 'complete' ? 'AI review completed alongside the rule-based checks.' : result.aiReview.status === 'failed' ? result.aiReview.message : 'Local review complete. Your manuscript was checked in this browser.'}
      </p>
      <ReviewSummary findings={result.findings} score={score} wordCount={result.analyzedWordCount} />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="grid gap-3 sm:grid-cols-[9rem_13rem_minmax(0,1fr)]">
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            Status
            <select
              className={fieldClassName}
              value={filter}
              onChange={(event) => setFilter(event.target.value as ReviewFilter)}
            >
              <option value="all">All statuses</option>
              {FINDING_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {STATUS_LABEL[status]}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            Category
            <select className={fieldClassName} value={category} onChange={(event) => setCategory(event.target.value)}>
              <option value="">All categories</option>
              {CATEGORIES.filter(({ id }) => result.findings.some((finding) => finding.category === id)).map(({ id, label }) => (
                <option key={id} value={id}>{label}</option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            Search findings
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search by term or explanation"
              className={fieldClassName}
            />
          </label>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={exportCsv}>
            Export all CSV
          </Button>
          <Button variant="ghost" onClick={() => document.getElementById('setup')?.scrollIntoView({ behavior: 'smooth' })}>
            Change settings
          </Button>
        </div>
      </div>

      {manuscript && <CorrectedDocxDownload result={result} manuscript={manuscript} />}

      <div
        ref={review}
        tabIndex={-1}
        onClick={(event) => {
          // Return pointer users to review shortcuts. Tab-focused buttons keep native Enter.
          if (event.detail && (event.target as HTMLElement).closest('button')) {
            event.currentTarget.focus({ preventScroll: true })
          }
        }}
        className="grid items-start gap-6 outline-none lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]"
      >
        <div className="flex flex-col gap-4">
          <p className="text-sm text-muted-foreground" role="status">
            Showing {visibleFindings.length} of {result.findings.length} findings
          </p>
          <FindingsList findings={visibleFindings} selectedId={selected?.id ?? null} />
          <FindingDetail
            finding={selected}
            position={selectedIndex + 1}
            total={visibleFindings.length}
            onNext={() => navigate(1)}
            onPrevious={() => navigate(-1)}
          />
        </div>

        <ManuscriptPreview findings={result.findings} />
      </div>
    </div>
  )
}

'use client'

import { ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { CATEGORY_BY_ID } from '@/lib/consistency/categories'
import { formatPercent } from '@/lib/consistency/format'
import { occurrenceCount, STATUS_LABEL } from '@/lib/consistency/metrics'
import { setActiveTarget, setFindingStatus, useSession } from '@/lib/consistency/store'
import type { Finding, FindingStatus } from '@/lib/consistency/types'

const DECISIONS: { status: FindingStatus; label: string }[] = [
  { status: 'accepted', label: 'Accept' },
  { status: 'rejected', label: 'Reject' },
  { status: 'ignored', label: 'Ignore' },
  { status: 'manual_review', label: 'Needs review' },
]

const CONTEXT_CHARACTERS = 40

interface FindingDetailProps {
  finding: Finding | null
  /** One-based position in the visible list; zero when the selected finding is filtered out. */
  position: number
  total: number
  onNext: () => void
}

export function FindingDetail({ finding, position, total, onNext }: FindingDetailProps) {
  const { analysis } = useSession()
  const blocks = analysis.result?.blocks ?? []

  if (!finding) {
    return (
      <section
        aria-label="Finding detail"
        className="flex flex-col items-start gap-4 rounded-xl border bg-card p-5 text-sm text-muted-foreground"
      >
        Select a finding to see its explanation, suggested fix, and locations.
        {total > 0 && (
          <Button size="sm" onClick={onNext}>
            Start reviewing
          </Button>
        )}
      </section>
    )
  }

  const category = CATEGORY_BY_ID[finding.category]
  const sourceUrl = finding.details.kind === 'proper_noun' ? finding.details.sourceUrl : null

  return (
    <section aria-label="Finding detail" className="flex flex-col gap-4 rounded-xl border bg-card p-5">
      <header className="flex flex-col gap-1">
        <p className="text-sm text-muted-foreground">
          {category.label} · {finding.subcategory}
        </p>
        <h2 className="font-serif text-xl break-words">“{finding.original}”</h2>
      </header>

      <p className="text-sm leading-relaxed">{finding.explanation}</p>

      {finding.details.kind === 'ai' && (
        <p className="text-sm text-muted-foreground">
          AI-detected · {finding.details.manualReviewRecommended ? 'Manual review recommended' : 'Review before accepting'}
        </p>
      )}

      {finding.suggestion && (
        <p className="text-sm">
          Suggested: <span className="font-medium">{finding.suggestion}</span>
        </p>
      )}

      <p className="text-sm text-muted-foreground">
        Confidence {formatPercent(finding.confidence)} · {occurrenceCount(finding)} occurrence
        {occurrenceCount(finding) === 1 ? '' : 's'} · {STATUS_LABEL[finding.status]}
      </p>

      {sourceUrl && (
        <a
          href={sourceUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="text-sm text-primary underline underline-offset-4"
        >
          Verification source (opens in a new tab)
        </a>
      )}

      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-medium">Locations</h3>
        <ul className="flex flex-col gap-2">
          {finding.locations.map((location, index) => {
            const block = blocks.find((candidate) => candidate.id === location.blockId)
            if (!block) return null
            const before = block.text.slice(Math.max(0, location.start - CONTEXT_CHARACTERS), location.start)
            const match = block.text.slice(location.start, location.end)
            const after = block.text.slice(location.end, location.end + CONTEXT_CHARACTERS)
            return (
              <li key={`${location.blockId}-${location.start}`}>
                <button
                  type="button"
                  onClick={() => void setActiveTarget({ findingId: finding.id, locationIndex: index })}
                  className="flex w-full flex-col gap-1 rounded-lg border px-3 py-2 text-left text-sm hover:bg-muted"
                >
                  <span className="text-xs text-muted-foreground">Paragraph {block.index + 1}</span>
                  <span className="break-words">
                    …{before}
                    <mark className="rounded-sm bg-accent/25 px-0.5">{match}</mark>
                    {after}…
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      </div>

      <div role="group" aria-label="Review decision" className="flex flex-wrap gap-2">
        {DECISIONS.map((decision) => {
          const isCurrent = finding.status === decision.status
          return (
            <Button
              key={decision.status}
              size="sm"
              variant={isCurrent ? 'default' : 'outline'}
              aria-pressed={isCurrent}
              disabled={decision.status === 'accepted' && !finding.suggestion}
              onClick={() => void setFindingStatus([finding.id], decision.status)}
            >
              {decision.label}
            </Button>
          )
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
        <p className="text-sm text-muted-foreground" role="status">
          {position > 0 ? `Suggestion ${position} of ${total}` : ''}
        </p>
        <Button size="sm" onClick={onNext} disabled={total < 2}>
          Next suggestion
          <ChevronRight aria-hidden="true" />
        </Button>
      </div>
    </section>
  )
}

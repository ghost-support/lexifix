'use client'

import { Button } from '@/components/ui/button'
import { CATEGORY_BY_ID } from '@/lib/consistency/categories'
import { formatPercent } from '@/lib/consistency/format'
import { occurrenceCount, STATUS_LABEL } from '@/lib/consistency/metrics'
import { setActiveTarget, setFindingStatus, undoAcceptedFinding, useSession } from '@/lib/consistency/store'
import type { Finding } from '@/lib/consistency/types'

const CONTEXT_CHARACTERS = 40

interface FindingDetailProps {
  finding: Finding | null
  /** One-based position in the visible list; zero when the selected finding is filtered out. */
  position: number
  total: number
  onNext: () => void
  onPrevious: () => void
}

export function FindingDetail({ finding, position, total, onNext, onPrevious }: FindingDetailProps) {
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

  const cannotNavigate = total === 0 || (total === 1 && position > 0)
  const category = CATEGORY_BY_ID[finding.category]
  const sourceUrl = finding.details.kind === 'proper_noun' ? finding.details.sourceUrl : null

  return (
    <section aria-label="Finding detail" className="@container overflow-hidden rounded-xl border bg-card">
      <div className="grid gap-2 border-b p-3">
        <div role="group" aria-label="Review decision" className="grid grid-cols-2 gap-2 [&>button]:transform-none! [&>button]:translate-none! @min-[25rem]:grid-cols-[1.2fr_1fr_1.4fr_1fr]">
          <Button
            size="sm"
            className="px-1"
            aria-keyshortcuts="Enter"
            disabled={!finding.suggestion}
            onClick={() => finding.acceptance
              ? void undoAcceptedFinding(finding.id)
              : void setFindingStatus([finding.id], 'accepted')}
          >
            {finding.acceptance ? 'Undo accepted' : 'Accept'}
          </Button>
          <Button size="sm" variant={finding.status === 'rejected' ? 'default' : 'outline'}
            aria-keyshortcuts="Delete" aria-pressed={finding.status === 'rejected'}
            onClick={() => void setFindingStatus([finding.id], 'rejected')}>
            Reject
          </Button>
          <Button size="sm" className="bg-indigo-600 px-1 text-white hover:bg-indigo-700" aria-keyshortcuts="ArrowRight"
            onClick={onNext} disabled={cannotNavigate}>
            Next suggestion
          </Button>
          <Button size="sm" variant={finding.status === 'ignored' ? 'default' : 'outline'}
            aria-pressed={finding.status === 'ignored'} onClick={() => void setFindingStatus([finding.id], 'ignored')}>
            Ignore
          </Button>
        </div>
        <div className="flex items-center justify-between gap-1">
          <Button size="sm" variant="ghost" className="px-1" aria-keyshortcuts="ArrowLeft"
            onClick={onPrevious} disabled={cannotNavigate}>
            Previous
          </Button>
          <p className="text-xs tabular-nums text-muted-foreground" role="status">
            {position > 0 ? `${position} of ${total}` : 'Filtered out'}
          </p>
          <Button size="sm" className="px-1" variant={finding.status === 'manual_review' ? 'default' : 'ghost'}
            aria-pressed={finding.status === 'manual_review'} onClick={() => void setFindingStatus([finding.id], 'manual_review')}>
            Needs review
          </Button>
        </div>
        <p className="text-center text-xs text-muted-foreground">
          ← / → navigate · Enter accepts · Delete rejects
        </p>
      </div>
      <div key={finding.id} className="flex h-[clamp(14rem,36vh,24rem)] flex-col gap-4 overflow-y-auto p-4 break-words">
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
      </div>
    </section>
  )
}

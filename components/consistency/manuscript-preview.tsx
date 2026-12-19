'use client'

import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { buildBlockSegments, type PreviewMode, type PreviewSegment, type SegmentTone } from '@/lib/consistency/preview'
import { setActiveTarget, useSession } from '@/lib/consistency/store'
import type { Finding } from '@/lib/consistency/types'
import { cn } from '@/lib/utils'

const TONE_CLASS: Record<SegmentTone, string> = {
  plain: '',
  issue: 'rounded-sm bg-accent/20 underline decoration-accent decoration-2 underline-offset-4',
  manual: 'rounded-sm bg-primary/10 underline decoration-primary decoration-dotted decoration-2 underline-offset-4',
  accepted: 'rounded-sm bg-primary/15 font-medium text-primary',
  ignored: 'text-muted-foreground line-through decoration-1',
  reference: 'text-muted-foreground',
}

const MODES: { value: PreviewMode; label: string }[] = [
  { value: 'original', label: 'Original' },
  { value: 'corrected', label: 'Corrected' },
]

function locationElementId(findingId: string, locationIndex: number) {
  return `finding-${findingId}-${locationIndex}`
}

export function ManuscriptPreview({ findings }: { findings: Finding[] }) {
  const article = useRef<HTMLElement>(null)
  const [mode, setMode] = useState<PreviewMode>('original')
  const { activeTarget, analysis } = useSession()
  const blocks = analysis.result?.blocks ?? []
  const activeFindingId = activeTarget?.findingId ?? null
  const activeLocationIndex = activeTarget?.locationIndex ?? 0

  useEffect(() => {
    if (!activeFindingId) return
    const element = document.getElementById(locationElementId(activeFindingId, activeLocationIndex))
    // Scroll only the manuscript. Moving the page also moves the review controls.
    const pane = article.current
    if (!pane || !element) return
    pane.scrollTop += element.getBoundingClientRect().top - pane.getBoundingClientRect().top
      - (pane.clientHeight - element.offsetHeight) / 2
  }, [activeFindingId, activeLocationIndex])

  return (
    <section aria-labelledby="manuscript-preview-title" className="flex flex-col gap-4 lg:sticky lg:top-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <h2 id="manuscript-preview-title" className="font-serif text-xl">
            Manuscript
          </h2>
          <p className="text-sm text-muted-foreground">
            {mode === 'original'
              ? 'Marked text shows each open finding.'
              : 'Accepted changes are applied. Other text keeps its original wording.'}
          </p>
        </div>
        <div role="group" aria-label="Preview mode" className="flex gap-1 rounded-lg bg-muted p-1">
          {MODES.map((option) => (
            <Button
              key={option.value}
              size="sm"
              variant={mode === option.value ? 'default' : 'ghost'}
              aria-pressed={mode === option.value}
              onClick={() => setMode(option.value)}
            >
              {option.label}
            </Button>
          ))}
        </div>
      </div>

      <article
        ref={article}
        aria-label="Manuscript text"
        className="flex max-h-[70vh] flex-col gap-4 overflow-y-auto rounded-xl border bg-card p-6 text-[1.0625rem] leading-relaxed sm:p-8"
      >
        {blocks.map((block) => (
          <BlockView
            key={block.id}
            segments={buildBlockSegments(block, findings, mode)}
            activeFindingId={activeFindingId}
            activeLocationIndex={activeLocationIndex}
          />
        ))}
      </article>
    </section>
  )
}

function BlockView({
  segments,
  activeFindingId,
  activeLocationIndex,
}: {
  segments: PreviewSegment[]
  activeFindingId: string | null
  activeLocationIndex: number
}) {
  return (
    <p className="whitespace-pre-wrap">
      {segments.map((segment) => (
        <SegmentView
          key={segment.key}
          segment={segment}
          isActive={segment.findingId === activeFindingId && segment.locationIndex === activeLocationIndex}
        />
      ))}
    </p>
  )
}

function SegmentView({ segment, isActive }: { segment: PreviewSegment; isActive: boolean }) {
  const { findingId, locationIndex = 0 } = segment

  if (!findingId) return <span>{segment.text}</span>

  return (
    <button
      type="button"
      id={locationElementId(findingId, locationIndex)}
      aria-current={isActive ? 'true' : undefined}
      onClick={() => void setActiveTarget({ findingId, locationIndex })}
      className={cn(
        'cursor-pointer',
        TONE_CLASS[segment.tone],
        isActive && 'ring-2 ring-ring ring-offset-2 ring-offset-card',
      )}
    >
      {segment.text}
    </button>
  )
}

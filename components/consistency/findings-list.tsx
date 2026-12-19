'use client'

import { useEffect, useRef } from 'react'
import { Badge } from '@/components/ui/badge'
import { CATEGORY_BY_ID } from '@/lib/consistency/categories'
import { occurrenceCount, STATUS_LABEL } from '@/lib/consistency/metrics'
import { setActiveTarget } from '@/lib/consistency/store'
import type { Finding } from '@/lib/consistency/types'
import { cn } from '@/lib/utils'

export function FindingsList({ findings, selectedId }: { findings: Finding[]; selectedId: string | null }) {
  const list = useRef<HTMLUListElement>(null)
  useEffect(() => {
    const pane = list.current
    const selected = pane?.querySelector('button[aria-pressed="true"]')
    if (!pane || !selected) return
    const bounds = pane.getBoundingClientRect()
    const row = selected.getBoundingClientRect()
    if (row.top < bounds.top || row.bottom > bounds.bottom) pane.scrollTop += row.top - bounds.top - 8
  }, [selectedId])

  if (findings.length === 0) {
    return (
      <p className="rounded-xl border bg-card p-5 text-sm text-muted-foreground">
        No findings match these filters.
      </p>
    )
  }

  return (
    <ul ref={list} aria-label="Findings" className="flex h-[clamp(10rem,28vh,18rem)] flex-col gap-1 overflow-y-auto rounded-xl border bg-card p-2">
      {findings.map((finding) => {
        const isSelected = finding.id === selectedId
        return (
          <li key={finding.id}>
            <button
              type="button"
              aria-pressed={isSelected}
              onClick={() => void setActiveTarget({ findingId: finding.id, locationIndex: 0 })}
              className={cn(
                'flex w-full flex-col gap-1 rounded-lg px-3 py-2 text-left text-sm transition-colors hover:bg-muted',
                isSelected && 'bg-muted ring-1 ring-ring',
              )}
            >
              <span className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">{CATEGORY_BY_ID[finding.category].label}</span>
                <Badge variant={finding.status}>{STATUS_LABEL[finding.status]}</Badge>
              </span>
              <span className="font-medium break-words">
                “{finding.original}”{finding.suggestion ? ` → “${finding.suggestion}”` : ''}
              </span>
              <span className="text-xs text-muted-foreground">
                {finding.subcategory} · {occurrenceCount(finding)} occurrence{occurrenceCount(finding) === 1 ? '' : 's'}
              </span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}

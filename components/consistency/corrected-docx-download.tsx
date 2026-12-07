'use client'

import { useId, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import {
  buildCorrectedDocx,
  correctedFileName,
  CorrectedDocxError,
} from '@/lib/consistency/corrected-docx'
import { downloadBlob } from '@/lib/consistency/export'
import type { AnalysisResult, ExtractedDocument } from '@/lib/consistency/types'

const AUTHOR_MAX_LENGTH = 100

const fieldClassName =
  'h-9 w-full rounded-lg border border-input bg-background px-2.5 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50'

function describeOutcome(appliedCount: number, skippedCount: number): string {
  const applied = `${appliedCount} tracked ${appliedCount === 1 ? 'change' : 'changes'} written.`
  if (skippedCount === 0) return applied
  const skipped = `${skippedCount} accepted ${skippedCount === 1 ? 'suggestion' : 'suggestions'} could not be placed and kept the original text.`
  return `${applied} ${skipped}`
}

export function CorrectedDocxDownload({
  result,
  manuscript,
}: {
  result: AnalysisResult
  manuscript: ExtractedDocument
}) {
  const inputId = useId()
  const [isOpen, setIsOpen] = useState(false)
  const [authorName, setAuthorName] = useState('')
  const [isBuilding, setIsBuilding] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [summary, setSummary] = useState<string | null>(null)
  const acceptedCount = result.findings.filter((finding) => finding.status === 'accepted').length

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const author = authorName.trim()
    if (!author) {
      setError('Enter your name. It is recorded as the author of each tracked change.')
      return
    }

    setError(null)
    setSummary(null)
    setIsBuilding(true)
    try {
      const { blob, appliedCount, skippedCount } = await buildCorrectedDocx({
        source: manuscript.source,
        blocks: result.blocks,
        findings: result.findings,
        authorName: author,
      })
      downloadBlob(correctedFileName(manuscript.fileName), blob)
      setSummary(describeOutcome(appliedCount, skippedCount))
    } catch (cause) {
      console.error('[v0] Corrected .docx build failed:', cause)
      setError(
        cause instanceof CorrectedDocxError
          ? cause.message
          : 'The corrected file could not be created. Try again.',
      )
    } finally {
      setIsBuilding(false)
    }
  }

  return (
    <div className="flex w-full flex-col gap-3">
      <div>
        <Button variant="outline" aria-expanded={isOpen} onClick={() => setIsOpen((open) => !open)}>
          Download corrected .docx
        </Button>
      </div>

      {isOpen && (
        <form
          onSubmit={handleSubmit}
          className="flex flex-col gap-3 rounded-xl border bg-card p-4 sm:flex-row sm:items-end"
        >
          <label htmlFor={inputId} className="flex flex-1 flex-col gap-1.5 text-sm font-medium">
            Your name
            <input
              id={inputId}
              value={authorName}
              onChange={(event) => setAuthorName(event.target.value)}
              maxLength={AUTHOR_MAX_LENGTH}
              autoComplete="name"
              required
              placeholder="Shown as the author of each tracked change"
              className={fieldClassName}
            />
          </label>
          <Button type="submit" disabled={isBuilding || acceptedCount === 0}>
            {isBuilding ? 'Preparing file...' : 'Download'}
          </Button>
        </form>
      )}

      {isOpen && (
        <p className="text-sm text-muted-foreground">
          New tracked changes are timestamped in India Standard Time (IST, UTC+05:30). Word may display the time in your device&apos;s time zone.
        </p>
      )}
      {isOpen && acceptedCount === 0 && (
        <p className="text-sm text-muted-foreground">
          Accept at least one suggestion to include it as a tracked change.
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {summary && (
        <p role="status" className="text-sm text-muted-foreground">
          {summary}
        </p>
      )}
    </div>
  )
}

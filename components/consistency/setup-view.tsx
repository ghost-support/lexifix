'use client'

import { useState } from 'react'
import { ArrowDown, CircleCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { startAnalysis, useSession } from '@/lib/consistency/store'
import { PreferencesPanel } from './preferences-panel'
import { UploadPanel } from './upload-panel'

export function SetupView() {
  const { document: manuscript, preferences, analysis } = useSession()
  const [includeAi, setIncludeAi] = useState(false)

  return (
    <fieldset disabled={analysis.status === 'running'} className="grid min-w-0 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <legend className="sr-only">Manuscript and house style</legend>
      <div className="flex flex-col gap-6">
        <UploadPanel />
      </div>

      <div className="flex flex-col gap-6">
        <PreferencesPanel />
        <section aria-labelledby="run-check-title" className="flex flex-col gap-4 rounded-xl border bg-card p-5">
          <div className="flex flex-col gap-1">
            <h2 id="run-check-title" className="font-serif text-xl">
              Run the check
            </h2>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Rule-based checks run in your browser. Optional AI review sends the extracted document text to the server and an external model provider.
            </p>
          </div>
          <label className="flex items-start gap-3 text-sm leading-relaxed">
            <input type="checkbox" checked={includeAi} onChange={(event) => setIncludeAi(event.target.checked)} className="mt-1 size-4" />
            <span>Include AI review. I understand the model provider may retain my manuscript text and responses to improve its models. Do not enable this for confidential material unless you have permission to share it.</span>
          </label>
          {analysis.status === 'complete' && analysis.result && (
            <div className="results-ready flex flex-col gap-3 rounded-lg border border-primary/20 bg-primary/5 p-4 sm:flex-row sm:items-center sm:justify-between" role="status">
              <div className="flex items-start gap-3">
                <CircleCheck aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-primary" />
                <div className="flex flex-col gap-1">
                  <p className="font-medium text-foreground">Your findings are ready</p>
                  <p className="text-sm text-muted-foreground">Your manuscript is ready to review below.</p>
                </div>
              </div>
              <Button
                size="lg"
                className="self-start sm:self-center"
                onClick={() => {
                  const heading = document.getElementById('review-title')
                  heading?.focus({ preventScroll: true })
                  heading?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'start' })
                }}
              >
                Jump to results <ArrowDown data-icon="inline-end" aria-hidden="true" />
              </Button>
            </div>
          )}
          {analysis.status === 'complete' && (
            <p className="text-sm text-muted-foreground">Running the check again replaces the current findings and review decisions.</p>
          )}
          <Button
            size="lg"
            variant={analysis.status === 'complete' ? 'outline' : 'default'}
            className="self-start"
            disabled={!manuscript}
            onClick={() => {
              if (manuscript) void startAnalysis(preferences, manuscript, includeAi)
            }}
          >
            {analysis.status === 'running' ? 'Checking…' : analysis.status === 'complete' ? 'Run check again' : 'Run consistency check'}
          </Button>
        </section>
      </div>
    </fieldset>
  )
}

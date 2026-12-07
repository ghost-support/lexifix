'use client'

import { Button } from '@/components/ui/button'
import { startAnalysis, useSession } from '@/lib/consistency/store'
import { PreferencesPanel } from './preferences-panel'
import { UploadPanel } from './upload-panel'

export function SetupView() {
  const { document: manuscript, preferences, analysis } = useSession()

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
              {manuscript
                ? `Checks ${manuscript.fileName} in your browser. The text is not uploaded to a server.`
                : 'Upload a .docx manuscript to begin. Findings are computed from its text in your browser.'}
            </p>
          </div>
          {analysis.status === 'complete' && (
            <p className="text-sm text-muted-foreground">Running the check again replaces the current findings and review decisions.</p>
          )}
          <Button
            size="lg"
            className="self-start"
            disabled={!manuscript}
            onClick={() => {
              if (manuscript) void startAnalysis(preferences, manuscript)
            }}
          >
            {analysis.status === 'running' ? 'Checking…' : analysis.status === 'complete' ? 'Run check again' : 'Run consistency check'}
          </Button>
        </section>
      </div>
    </fieldset>
  )
}

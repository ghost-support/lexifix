'use client'

import { Button } from '@/components/ui/button'
import { startAnalysis, useSession } from '@/lib/consistency/store'
import { PreferencesPanel } from './preferences-panel'
import { RecentAnalyses } from './recent-analyses'
import { UploadPanel } from './upload-panel'

export function SetupView() {
  const { document: manuscript, preferences } = useSession()
  const documentName = manuscript?.fileName ?? 'Sample manuscript'

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <div className="flex flex-col gap-6">
        <UploadPanel />
        <RecentAnalyses />
      </div>

      <div className="flex flex-col gap-6">
        <PreferencesPanel />
        <section aria-labelledby="run-check-title" className="flex flex-col gap-4 rounded-xl border bg-card p-5">
          <div className="flex flex-col gap-1">
            <h2 id="run-check-title" className="font-serif text-xl">
              Run the check
            </h2>
            <p className="text-sm leading-relaxed text-muted-foreground">
              This demonstration build reports findings from a sample manuscript, so the results do not depend on your
              upload. Your file&apos;s text and metadata are read in the browser only.
            </p>
          </div>
          <Button size="lg" className="self-start" onClick={() => void startAnalysis(preferences, documentName)}>
            Run consistency check
          </Button>
        </section>
      </div>
    </div>
  )
}

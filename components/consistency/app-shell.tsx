'use client'

import { useSession } from '@/lib/consistency/store'
import { AnalysisProgress } from './analysis-progress'
import { ReviewWorkspace } from './review-workspace'
import { SetupView } from './setup-view'

export function ConsistencyApp() {
  const { analysis } = useSession()

  return (
    <div className="min-h-screen">
      <header className="border-b bg-card">
        <div className="mx-auto flex max-w-7xl flex-col items-center gap-3 px-4 py-8 text-center sm:px-6 sm:py-10">
          <img src="/lexifix-mark.svg" alt="" width={56} height={56} className="size-14" />
          <div className="flex flex-col items-center gap-1">
            <p className="text-sm font-medium tracking-wide text-primary">Editorial consistency</p>
            <h1 className="font-serif text-4xl text-balance">LexiFix</h1>
          </div>
          <p className="max-w-xl text-sm leading-relaxed text-muted-foreground text-pretty">
            Find spelling, punctuation, abbreviation, number, and naming inconsistencies across a manuscript, then
            review each one before exporting.
          </p>
        </div>
      </header>

      <main className="mx-auto flex max-w-7xl flex-col gap-8 px-4 py-8 sm:px-6">
        <section id="setup" aria-label="Manuscript and house style">
          <SetupView />
        </section>
        {analysis.status === 'running' && <AnalysisProgress progress={analysis.progress} />}
        {analysis.status === 'complete' && analysis.result && (
          <section aria-labelledby="review-title" className="flex scroll-mt-6 flex-col gap-4 border-t pt-8">
            <div className="flex flex-col gap-1">
              <h2 id="review-title" tabIndex={-1} className="scroll-mt-6 font-serif text-2xl focus:outline-none">Review your manuscript</h2>
              <p className="text-sm text-muted-foreground">Review findings and export your changes below. Run the check again to apply updated settings.</p>
            </div>
            <ReviewWorkspace result={analysis.result} />
          </section>
        )}
      </main>
    </div>
  )
}

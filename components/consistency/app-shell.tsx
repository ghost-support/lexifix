'use client'

import { useSession } from '@/lib/consistency/store'
import { AnalysisProgress } from './analysis-progress'
import { ReviewWorkspace } from './review-workspace'
import { SetupView } from './setup-view'
import { ThemeToggle } from './theme-toggle'

export function ConsistencyApp() {
  const { analysis } = useSession()

  return (
    <div className="min-h-screen">
      <header className="border-b bg-card text-card-foreground">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-4 sm:px-6">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <img src="/lexifix-mark.svg" alt="" width={40} height={40} className="size-10" />
              <div className="flex flex-col">
                <h1 className="font-serif text-2xl leading-none">LexiFix</h1>
                <p className="text-sm text-muted-foreground">Editorial consistency</p>
              </div>
            </div>
            <ThemeToggle />
          </div>
          <p className="text-sm leading-relaxed text-muted-foreground text-pretty">
            Find and review inconsistencies across your manuscript.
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

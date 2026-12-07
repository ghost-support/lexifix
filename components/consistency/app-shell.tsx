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
        <div className="mx-auto flex max-w-7xl flex-col gap-1 px-4 py-6 sm:px-6">
          <p className="text-sm font-medium text-primary">Editorial consistency</p>
          <h1 className="font-serif text-3xl text-balance">Manuscript Consistency Checker</h1>
          <p className="max-w-2xl text-sm text-muted-foreground text-pretty">
            Find spelling, punctuation, abbreviation, number, and naming inconsistencies across a manuscript, then
            review each one before exporting.
          </p>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        {analysis.status === 'idle' && <SetupView />}
        {analysis.status === 'running' && <AnalysisProgress progress={analysis.progress} />}
        {analysis.status === 'complete' && analysis.result && <ReviewWorkspace result={analysis.result} />}
      </main>
    </div>
  )
}

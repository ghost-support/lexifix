import { Check, Circle, LoaderCircle } from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { CATEGORIES } from '@/lib/consistency/categories'
import type { CategoryId, StageProgress, StageStatus } from '@/lib/consistency/types'

const STATUS_TEXT: Record<StageStatus, string> = {
  queued: 'Queued',
  running: 'Running',
  complete: 'Complete',
}

export function AnalysisProgress({ progress }: { progress: Record<CategoryId, StageProgress> }) {
  const completed = CATEGORIES.filter((category) => progress[category.id].status === 'complete').length
  const percent = Math.round(
    CATEGORIES.reduce((sum, category) => sum + progress[category.id].percent, 0) / CATEGORIES.length,
  )

  return (
    <Card className="mx-auto w-full max-w-3xl gap-7 py-6 sm:py-8">
      <CardHeader className="gap-2 px-6 sm:px-8">
        <CardTitle className="text-lg">Checking the manuscript</CardTitle>
        <CardDescription role="status" className="leading-relaxed">
          {completed} of {CATEGORIES.length} checks complete · {percent}% overall
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-7 px-6 sm:px-8">
        <div
          role="progressbar"
          aria-label="Analysis progress"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          className="h-3 overflow-hidden rounded-full bg-muted/70 ring-1 ring-border/70"
        >
          <div className="h-full rounded-full bg-primary transition-[width] duration-500" style={{ width: `${percent}%` }} />
        </div>

        <ol className="flex flex-col divide-y divide-border/70">
          {CATEGORIES.map((category) => {
            const stage = progress[category.id]
            const { status } = stage
            return (
              <li key={category.id} className="flex items-center gap-4 py-4 text-sm first:pt-0 last:pb-0">
                {status === 'complete' && <Check aria-hidden="true" className="size-4 text-primary" />}
                {status === 'running' && (
                  <LoaderCircle aria-hidden="true" className="size-4 animate-spin text-primary" />
                )}
                {status === 'queued' && <Circle aria-hidden="true" className="size-4 text-muted-foreground" />}
                <div className="min-w-0 flex-1">
                  <div className="flex justify-between gap-3">
                    <span className={status === 'queued' ? 'text-muted-foreground' : 'font-medium'}>{category.label}</span>
                    <span className="shrink-0 text-muted-foreground">{stage.percent}%</span>
                  </div>
                  {status === 'running' && stage.detail && (
                    <p className="mt-1 truncate text-xs text-muted-foreground">{stage.detail}</p>
                  )}
                  <div
                    role="progressbar"
                    aria-label={`${category.label} progress`}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={stage.percent}
                    className="mt-3 h-2 overflow-hidden rounded-full bg-muted/70 ring-1 ring-border/70"
                  >
                    <div className="h-full rounded-full bg-primary transition-[width] duration-300" style={{ width: `${stage.percent}%` }} />
                  </div>
                </div>
                <span className="sr-only">{STATUS_TEXT[status]}</span>
              </li>
            )
          })}
        </ol>
      </CardContent>
    </Card>
  )
}

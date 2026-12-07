import { Check, Circle, LoaderCircle } from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { CATEGORIES } from '@/lib/consistency/categories'
import type { CategoryId, StageStatus } from '@/lib/consistency/types'

const STATUS_TEXT: Record<StageStatus, string> = {
  queued: 'Queued',
  running: 'Running',
  complete: 'Complete',
}

export function AnalysisProgress({ progress }: { progress: Record<CategoryId, StageStatus> }) {
  const completed = CATEGORIES.filter((category) => progress[category.id] === 'complete').length
  const percent = Math.round((completed / CATEGORIES.length) * 100)

  return (
    <Card className="mx-auto max-w-2xl">
      <CardHeader>
        <CardTitle>Checking the manuscript</CardTitle>
        <CardDescription role="status">
          {completed} of {CATEGORIES.length} checks complete
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        <div
          role="progressbar"
          aria-label="Analysis progress"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          className="h-2 overflow-hidden rounded-full bg-muted"
        >
          <div className="h-full bg-primary transition-[width] duration-500" style={{ width: `${percent}%` }} />
        </div>

        <ol className="flex flex-col gap-3">
          {CATEGORIES.map((category) => {
            const status = progress[category.id]
            return (
              <li key={category.id} className="flex items-center gap-3 text-sm">
                {status === 'complete' && <Check aria-hidden="true" className="size-4 text-primary" />}
                {status === 'running' && (
                  <LoaderCircle aria-hidden="true" className="size-4 animate-spin text-primary" />
                )}
                {status === 'queued' && <Circle aria-hidden="true" className="size-4 text-muted-foreground" />}
                <span className={status === 'queued' ? 'text-muted-foreground' : 'font-medium'}>{category.label}</span>
                <span className="ml-auto text-muted-foreground">{STATUS_TEXT[status]}</span>
              </li>
            )
          })}
        </ol>
      </CardContent>
    </Card>
  )
}

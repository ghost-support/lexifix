import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { DEMO_RECENT_ANALYSES } from '@/lib/consistency/demo/recent-analyses'
import { formatCount, formatDate } from '@/lib/consistency/format'

export function RecentAnalyses() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Recent checks</CardTitle>
        <CardDescription>Sample history from this demonstration build.</CardDescription>
      </CardHeader>
      <CardContent>
        <ul className="divide-y">
          {DEMO_RECENT_ANALYSES.map((item) => (
            <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
              <div className="min-w-0">
                <p className="truncate font-medium">{item.fileName}</p>
                <p className="text-sm text-muted-foreground">
                  {formatDate(item.analyzedAt)} · {formatCount(item.wordCount)} words
                </p>
              </div>
              <p className="text-sm text-muted-foreground">
                {item.totalIssues} issues · score {item.consistencyScore}
              </p>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  )
}

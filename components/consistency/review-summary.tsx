'use client'

import { Button } from '@/components/ui/button'
import { CATEGORY_BY_ID } from '@/lib/consistency/categories'
import { formatCount } from '@/lib/consistency/format'
import { categoryStats, countByStatus } from '@/lib/consistency/metrics'
import { applyCategoryDecision } from '@/lib/consistency/store'
import type { Finding } from '@/lib/consistency/types'

export function ReviewSummary({
  findings,
  score,
  wordCount,
}: {
  findings: Finding[]
  score: number
  wordCount: number
}) {
  const counts = countByStatus(findings)
  const open = counts.pending + counts.manual_review
  const resolved = counts.accepted + counts.rejected + counts.ignored
  const stats = categoryStats(findings)

  return (
    <section
      aria-labelledby="review-summary-title"
      className="grid gap-6 rounded-xl border bg-card p-5 lg:grid-cols-[auto_minmax(0,1fr)]"
    >
      <div className="flex flex-col gap-1">
        <h2 id="review-summary-title" className="text-sm font-medium text-muted-foreground">
          Consistency score
        </h2>
        <p className="font-serif text-5xl">{score}</p>
        <p className="text-sm text-muted-foreground">{formatCount(wordCount)} words analysed</p>
      </div>

      <div className="flex flex-col gap-4">
        <dl className="grid grid-cols-3 gap-3 text-sm">
          <div className="rounded-lg bg-muted p-3">
            <dt className="text-muted-foreground">Open</dt>
            <dd className="text-lg font-medium">{open}</dd>
          </div>
          <div className="rounded-lg bg-muted p-3">
            <dt className="text-muted-foreground">Resolved</dt>
            <dd className="text-lg font-medium">{resolved}</dd>
          </div>
          <div className="rounded-lg bg-muted p-3">
            <dt className="text-muted-foreground">Total</dt>
            <dd className="text-lg font-medium">{findings.length}</dd>
          </div>
        </dl>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">Findings by category</caption>
            <thead className="text-muted-foreground">
              <tr>
                <th scope="col" className="py-2 font-medium">
                  Category
                </th>
                <th scope="col" className="py-2 text-right font-medium">
                  Open
                </th>
                <th scope="col" className="py-2 text-right font-medium">
                  Total
                </th>
                <th scope="col" className="py-2 text-right font-medium">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {stats.map((stat) => {
                const statOpen = stat.statusCounts.pending + stat.statusCounts.manual_review
                const undo = stat.bulkAccepted > 0
                return (
                  <tr key={stat.id}>
                    <th scope="row" className="py-2 font-normal">
                      {CATEGORY_BY_ID[stat.id].label}
                    </th>
                    <td className="py-2 text-right tabular-nums">{statOpen}</td>
                    <td className="py-2 text-right tabular-nums">{stat.findings}</td>
                    <td className="h-11 py-2 text-right">
                      {undo || stat.eligible > 0 ? (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => void applyCategoryDecision(stat.id, undo)}
                        >
                          {undo ? 'Undo accepted' : 'Accept eligible'} ({undo ? stat.bulkAccepted : stat.eligible})
                        </Button>
                      ) : statOpen > 0 ? (
                        <span className="text-xs text-muted-foreground">Review individually</span>
                      ) : null}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  )
}

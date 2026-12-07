export interface RecentAnalysis {
  id: string
  fileName: string
  analyzedAt: string
  wordCount: number
  totalIssues: number
  consistencyScore: number
}

/** Sample history shown on the dashboard. These are demonstration records only. */
export const DEMO_RECENT_ANALYSES: RecentAnalysis[] = [
  {
    id: 'demo-1',
    fileName: 'Regional-press-survey-draft-v3.docx',
    analyzedAt: '2026-12-02T09:40:00Z',
    wordCount: 6412,
    totalIssues: 37,
    consistencyScore: 81,
  },
  {
    id: 'demo-2',
    fileName: 'Style-review-methods-final.docx',
    analyzedAt: '2026-11-24T16:12:00Z',
    wordCount: 3188,
    totalIssues: 22,
    consistencyScore: 88,
  },
]

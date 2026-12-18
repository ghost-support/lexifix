import { runAiReview } from './ai-review'
import { buildBlocks, CATEGORY_RULES } from '../analysis'
import { REFERENCES_HEADING } from '../analysis/abbreviations'
import { CATEGORY_IDS } from '../categories'
import { istTimestamp } from '../format'
import type { AnalysisResult, CategoryId, EditorialPreferences, Finding, ParagraphContext, StageProgress, StageStatus } from '../types'

/*
 * Analysis API boundary. The browser runs the consistency rules over the
 * paragraphs of the uploaded .docx. A server-side service can replace this
 * module by implementing ConsistencyApi (taking the same paragraphs and
 * reporting stage progress) without changing the UI or the session store.
 */

export interface AnalysisRequest {
  paragraphs: string[]
  paragraphContexts?: ParagraphContext[]
  wordCount: number
  preferences: EditorialPreferences
  includeAi: boolean
}

export type AnalysisProgressHandler = (progress: Record<CategoryId, StageProgress>) => void

export interface ConsistencyApi {
  runAnalysis(request: AnalysisRequest, onProgress: AnalysisProgressHandler): Promise<AnalysisResult>
}

function createProgress(status: StageStatus): Record<CategoryId, StageProgress> {
  const percent = status === 'complete' ? 100 : 0
  return Object.fromEntries(CATEGORY_IDS.map((id) => [id, { status, percent }])) as Record<CategoryId, StageProgress>
}

// Yields to the browser so each stage's "running" state renders before its rules run.
const nextTask = () => new Promise<void>((resolve) => setTimeout(resolve, 0))

export function createLocalAnalysisApi(): ConsistencyApi {
  return {
    async runAnalysis({ paragraphs, paragraphContexts, wordCount, preferences, includeAi }, onProgress) {
      const blocks = buildBlocks(paragraphs, paragraphContexts)
      // Keep the full manuscript for preview and export, with original block IDs.
      const references = blocks.findIndex((block) =>
        block.context?.kind !== 'table' && REFERENCES_HEADING.test(block.text.trim()),
      )
      const body = references < 0 ? blocks : blocks.slice(0, references)
      const progress = createProgress('queued')
      onProgress({ ...progress })

      const findings: Finding[] = []
      for (const id of CATEGORY_IDS.filter((category) => category !== 'ai_issues')) {
        progress[id] = { status: 'running', percent: 0 }
        onProgress({ ...progress })
        await nextTask()
        findings.push(...CATEGORY_RULES[id](body, preferences))
        progress[id] = { status: 'complete', percent: 100 }
        onProgress({ ...progress })
      }

      let aiReview: AnalysisResult['aiReview'] = { status: 'skipped' }
      if (includeAi) {
        progress.ai_issues = { status: 'running', percent: 0, detail: 'Preparing AI review' }
        onProgress({ ...progress })
        try {
          findings.push(...await runAiReview(blocks, preferences, findings, ({ percent, detail }) => {
            progress.ai_issues = { status: 'running', percent, detail }
            onProgress({ ...progress })
          }))
          aiReview = { status: 'complete' }
        } catch (error) {
          aiReview = { status: 'failed', message: error instanceof Error ? error.message : 'AI review could not be completed.' }
        }
      }
      progress.ai_issues = { status: 'complete', percent: 100 }
      onProgress({ ...progress })

      return {
        findings,
        blocks,
        analyzedWordCount: wordCount,
        completedAt: istTimestamp(),
        aiReview,
      }
    },
  }
}

export const consistencyApi: ConsistencyApi = createLocalAnalysisApi()

export { createProgress }

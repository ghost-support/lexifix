import { buildBlocks, CATEGORY_RULES } from '../analysis'
import { CATEGORY_IDS } from '../categories'
import { istTimestamp } from '../format'
import type { AnalysisResult, CategoryId, EditorialPreferences, Finding, ParagraphContext, StageStatus } from '../types'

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
}

export type AnalysisProgressHandler = (progress: Record<CategoryId, StageStatus>) => void

export interface ConsistencyApi {
  runAnalysis(request: AnalysisRequest, onProgress: AnalysisProgressHandler): Promise<AnalysisResult>
}

function createProgress(status: StageStatus): Record<CategoryId, StageStatus> {
  return Object.fromEntries(CATEGORY_IDS.map((id) => [id, status])) as Record<CategoryId, StageStatus>
}

// Yields to the browser so each stage's "running" state renders before its rules run.
const nextTask = () => new Promise<void>((resolve) => setTimeout(resolve, 0))

export function createLocalAnalysisApi(): ConsistencyApi {
  return {
    async runAnalysis({ paragraphs, paragraphContexts, wordCount, preferences }, onProgress) {
      const blocks = buildBlocks(paragraphs, paragraphContexts)
      const progress = createProgress('queued')
      onProgress({ ...progress })

      const findings: Finding[] = []
      for (const id of CATEGORY_IDS) {
        progress[id] = 'running'
        onProgress({ ...progress })
        await nextTask()
        findings.push(...CATEGORY_RULES[id](blocks, preferences))
        progress[id] = 'complete'
        onProgress({ ...progress })
      }

      return {
        findings,
        blocks,
        analyzedWordCount: wordCount,
        completedAt: istTimestamp(),
      }
    },
  }
}

export const consistencyApi: ConsistencyApi = createLocalAnalysisApi()

export { createProgress }

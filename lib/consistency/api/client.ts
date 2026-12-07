import { CATEGORY_IDS } from '../categories'
import { buildDemonstrationFindings } from '../demo/findings'
import { DEMO_MANUSCRIPT_WORD_COUNT } from '../demo/manuscript'
import type { AnalysisResult, CategoryId, EditorialPreferences, StageStatus } from '../types'

/*
 * Analysis API boundary. The demonstration implementation below returns sample
 * findings. A FastAPI backend can replace it by implementing the same interface
 * (for example, posting the uploaded .docx and polling stage progress) without
 * changing the UI or the session store.
 */

export interface AnalysisRequest {
  documentName: string
  preferences: EditorialPreferences
}

export type AnalysisProgressHandler = (progress: Record<CategoryId, StageStatus>) => void

export interface ConsistencyApi {
  runAnalysis(request: AnalysisRequest, onProgress: AnalysisProgressHandler): Promise<AnalysisResult>
}

const STAGE_DURATION_MS = 650

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

function createProgress(status: StageStatus): Record<CategoryId, StageStatus> {
  return Object.fromEntries(CATEGORY_IDS.map((id) => [id, status])) as Record<CategoryId, StageStatus>
}

export function createDemonstrationApi(): ConsistencyApi {
  return {
    async runAnalysis({ preferences }, onProgress) {
      const progress = createProgress('queued')
      onProgress({ ...progress })

      for (const id of CATEGORY_IDS) {
        progress[id] = 'running'
        onProgress({ ...progress })
        await wait(STAGE_DURATION_MS)
        progress[id] = 'complete'
        onProgress({ ...progress })
      }

      return {
        findings: buildDemonstrationFindings(preferences),
        analyzedWordCount: DEMO_MANUSCRIPT_WORD_COUNT,
        completedAt: new Date().toISOString(),
      }
    },
  }
}

export const consistencyApi: ConsistencyApi = createDemonstrationApi()

export { createProgress }

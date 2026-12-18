import useSWR, { mutate } from 'swr'
import { consistencyApi, createProgress } from './api/client'
import { istTimestamp } from './format'
import type {
  ActiveTarget,
  CategoryId,
  EditorialPreferences,
  ExtractedDocument,
  Finding,
  FindingStatus,
  SessionState,
} from './types'

/*
 * Shared session state lives in the SWR cache so every page and panel reads the
 * same review state. It is kept in memory only; nothing is written to storage.
 */

export const SESSION_KEY = 'consistency-session'

export const DEFAULT_PREFERENCES: EditorialPreferences = {
  spelling: 'british',
  serialComma: 'use',
  dateFormat: 'uk',
  numberRules: {
    unitsAsNumerals: true,
    spellOutSentenceStart: true,
    flagMixedSentences: true,
  },
}

export const INITIAL_SESSION: SessionState = {
  document: null,
  preferences: DEFAULT_PREFERENCES,
  analysis: {
    status: 'idle',
    progress: createProgress('queued'),
    startedAt: null,
    result: null,
  },
  activeTarget: null,
}

export function useSession(): SessionState {
  const { data } = useSWR<SessionState>(SESSION_KEY, null, {
    fallbackData: INITIAL_SESSION,
    revalidateOnFocus: false,
    revalidateOnMount: false,
  })
  return data ?? INITIAL_SESSION
}

function updateSession(update: (session: SessionState) => SessionState) {
  return mutate<SessionState>(SESSION_KEY, (current) => update(current ?? INITIAL_SESSION), { revalidate: false })
}

function updateFindings(update: (findings: Finding[]) => Finding[]) {
  return updateSession((session) => {
    if (!session.analysis.result) return session
    return {
      ...session,
      analysis: {
        ...session.analysis,
        result: { ...session.analysis.result, findings: update(session.analysis.result.findings) },
      },
    }
  })
}

export function setExtractedDocument(document: ExtractedDocument | null) {
  return updateSession((session) => ({
    ...session,
    document,
    analysis: INITIAL_SESSION.analysis,
    activeTarget: null,
  }))
}

export function setPreferences(update: (preferences: EditorialPreferences) => EditorialPreferences) {
  return updateSession((session) => ({ ...session, preferences: update(session.preferences) }))
}

export async function startAnalysis(preferences: EditorialPreferences, manuscript: ExtractedDocument, includeAi: boolean) {
  await updateSession((session) => ({
    ...session,
    activeTarget: null,
    analysis: {
      status: 'running',
      progress: createProgress('queued'),
      startedAt: istTimestamp(),
      result: null,
    },
  }))

  const request = { paragraphs: manuscript.paragraphs, paragraphContexts: manuscript.paragraphContexts, wordCount: manuscript.wordCount, preferences, includeAi }
  const result = await consistencyApi.runAnalysis(request, (progress) =>
    updateSession((session) => ({ ...session, analysis: { ...session.analysis, progress } })),
  )

  await updateSession((session) => ({
    ...session,
    analysis: { ...session.analysis, status: 'complete', progress: createProgress('complete'), result },
  }))
}

export function setFindingStatus(findingIds: string[], status: FindingStatus) {
  const targets = new Set(findingIds)
  return updateFindings((findings) =>
    findings.map((finding) => (targets.has(finding.id) ? { ...finding, status } : finding)),
  )
}

export function acceptPendingInCategory(category: CategoryId) {
  return updateFindings((findings) =>
    findings.map((finding) =>
      finding.category === category && isBulkAcceptable(finding)
        ? { ...finding, status: 'accepted' as const }
        : finding,
    ),
  )
}

/** Entities are only bulk-accepted once verified; identified entities need a review first. */
export function isBulkAcceptable(finding: Finding): boolean {
  if (finding.status !== 'pending' || !finding.suggestion) return false
  if (finding.details.kind === 'spelling' && finding.details.issueType === 'possible typo') return false
  if (finding.details.kind === 'ai') return false
  if (finding.details.kind === 'proper_noun') return finding.details.verification === 'verified'
  return true
}

export function setActiveTarget(target: ActiveTarget | null) {
  return updateSession((session) => ({ ...session, activeTarget: target }))
}

export function resetAnalysis() {
  return updateSession((session) => ({ ...session, activeTarget: null, analysis: INITIAL_SESSION.analysis }))
}

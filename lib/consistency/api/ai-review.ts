import { aiContextSchema, aiFindingsSchema, type AiFinding } from '../ai-schema'
import type { DocumentBlock, EditorialPreferences, Finding } from '../types'

const MAX_DOCUMENT_CHARS = 180000
const CHUNK_CHARS = 2500
const SEGMENT_OVERLAP = 250

type Segment = { id: string; text: string; kind: string; offset: number }
export type AiReviewProgress = { percent: number; detail: string }

export function segmentBlocks(blocks: DocumentBlock[], overlap = SEGMENT_OVERLAP): Segment[] {
  return blocks.flatMap((block) => {
    const segments: Segment[] = []
    const step = CHUNK_CHARS - overlap
    for (let offset = 0; offset < block.text.length;) {
      segments.push({ id: block.id, text: block.text.slice(offset, offset + CHUNK_CHARS), kind: block.context?.kind ?? 'paragraph', offset })
      if (offset + CHUNK_CHARS >= block.text.length) break
      offset += step
    }
    return segments
  })
}

export function makeChunks(segments: Segment[]): Segment[][] {
  const chunks: Segment[][] = []
  for (const segment of segments) {
    const last = chunks[chunks.length - 1]
    if (!last || last.reduce((sum, item) => sum + item.text.length, 0) + segment.text.length > CHUNK_CHARS) chunks.push([segment])
    else last.push(segment)
  }
  return chunks
}

export function locateFindings(proposals: AiFinding[], segments: Segment[], existing: Finding[]): Finding[] {
  const result: Finding[] = []
  for (const proposal of proposals) {
    const matches = new Set(segments.filter((segment) => segment.id === proposal.blockId).flatMap((segment) => {
      const offsets: number[] = []
      for (let start = segment.text.indexOf(proposal.original); start !== -1; start = segment.text.indexOf(proposal.original, start + 1)) offsets.push(segment.offset + start)
      return offsets
    }))
    const start = matches.values().next().value
    if (matches.size !== 1 || start === undefined || proposal.original === proposal.suggestion) continue
    const end = start + proposal.original.length
    const duplicate = [...existing, ...result].some((finding) => finding.locations.some((location) =>
      location.blockId === proposal.blockId && location.start < end && start < location.end,
    ))
    if (duplicate) continue
    const manual = proposal.manualReview || proposal.confidence < 0.8 || proposal.suggestion === null
    result.push({
      id: `ai-${proposal.blockId}-${start}-${result.length}`,
      category: proposal.category,
      subcategory: proposal.subcategory,
      original: proposal.original,
      suggestion: proposal.suggestion,
      explanation: proposal.explanation,
      confidence: proposal.confidence,
      severity: 'medium',
      status: manual ? 'manual_review' : 'pending',
      locations: [{ blockId: proposal.blockId, start, end, replacement: proposal.suggestion ?? proposal.original }],
      details: { kind: 'ai', manualReviewRecommended: manual },
    })
  }
  return result
}

async function callReview(mode: 'context' | 'chunk' | 'final', blocks: Segment[], preferences: EditorialPreferences, context = '') {
  const response = await fetch('/api/ai-review', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mode, blocks: blocks.map(({ id, text, kind }) => ({ id, text, kind })), preferences, context }),
  })
  if (!response.ok) {
    const payload = await response.json() as { error?: string }
    throw new Error(payload.error || 'AI review could not be completed. The rule-based findings are still available; try again later.')
  }
  return response.json() as Promise<unknown>
}

export async function runAiReview(
  blocks: DocumentBlock[],
  preferences: EditorialPreferences,
  existing: Finding[],
  onProgress: (progress: AiReviewProgress) => void = () => {},
) {
  const segments = segmentBlocks(blocks)
  const documentSegments = segmentBlocks(blocks, 0)
  if (!segments.length) return []
  if (blocks.reduce((sum, block) => sum + block.text.length, 0) > MAX_DOCUMENT_CHARS || documentSegments.length > 5000) {
    throw new Error('AI review supports up to 180,000 characters. The rule-based findings are still available.')
  }
  const chunks = makeChunks(segments)
  const finalChunks = documentSegments.length > 1 ? makeChunks(documentSegments) : []
  const totalSteps = chunks.length + finalChunks.length + 1
  let completedSteps = 0
  const reportProgress = (detail: string) => {
    onProgress({ percent: Math.round((completedSteps / totalSteps) * 100), detail })
  }

  reportProgress('Summarizing document context')
  const { context } = aiContextSchema.parse(await callReview('context', documentSegments, preferences))
  completedSteps += 1
  reportProgress('Document context ready')

  const findings: Finding[] = []
  for (const [index, chunk] of chunks.entries()) {
    reportProgress(`Reviewing text chunk ${index + 1} of ${chunks.length}`)
    const response = aiFindingsSchema.parse(await callReview('chunk', chunk, preferences, context))
    findings.push(...locateFindings(response.findings, segments, [...existing, ...findings]))
    completedSteps += 1
    reportProgress(`Reviewed text chunk ${index + 1} of ${chunks.length}`)
  }

  for (const [index, finalChunk] of finalChunks.entries()) {
    reportProgress(`Comparing document-wide consistency ${index + 1} of ${finalChunks.length}`)
    const final = aiFindingsSchema.parse(await callReview('final', finalChunk, preferences, context))
    findings.push(...locateFindings(final.findings, segments, [...existing, ...findings]))
    completedSteps += 1
  }
  reportProgress('AI review complete')
  return findings
}

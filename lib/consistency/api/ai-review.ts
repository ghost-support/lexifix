import { aiContextSchema, aiFindingsSchema, type AiFinding } from '../ai-schema'
import type { DocumentBlock, EditorialPreferences, Finding } from '../types'

const MAX_DOCUMENT_CHARS = 180000
const CHUNK_CHARS = 10000

type Segment = { id: string; text: string; kind: string; offset: number }

export function segmentBlocks(blocks: DocumentBlock[]): Segment[] {
  return blocks.flatMap((block) => {
    const segments: Segment[] = []
    for (let offset = 0; offset < block.text.length; offset += CHUNK_CHARS) {
      segments.push({ id: block.id, text: block.text.slice(offset, offset + CHUNK_CHARS), kind: block.context?.kind ?? 'paragraph', offset })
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
    const matches = segments.filter((segment) => segment.id === proposal.blockId).flatMap((segment) => {
      const offsets: number[] = []
      for (let start = segment.text.indexOf(proposal.original); start !== -1; start = segment.text.indexOf(proposal.original, start + 1)) offsets.push(segment.offset + start)
      return offsets
    })
    if (matches.length !== 1 || proposal.original === proposal.suggestion) continue
    const start = matches[0]
    const end = start + proposal.original.length
    const duplicate = [...existing, ...result].some((finding) => finding.locations.some((location) =>
      location.blockId === proposal.blockId && location.start < end && start < location.end &&
      (finding.original === proposal.original || (proposal.suggestion !== null && location.replacement === proposal.suggestion)),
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
  if (!response.ok) throw new Error('AI review could not be completed. The rule-based findings are still available; try again later.')
  return response.json() as Promise<unknown>
}

export async function runAiReview(blocks: DocumentBlock[], preferences: EditorialPreferences, existing: Finding[]) {
  const segments = segmentBlocks(blocks)
  if (!segments.length) return []
  if (segments.reduce((sum, segment) => sum + segment.text.length, 0) > MAX_DOCUMENT_CHARS || segments.length > 5000) {
    throw new Error('AI review supports up to 180,000 characters. The rule-based findings are still available.')
  }
  const { context } = aiContextSchema.parse(await callReview('context', segments, preferences))
  const findings: Finding[] = []
  for (const chunk of makeChunks(segments)) {
    const response = aiFindingsSchema.parse(await callReview('chunk', chunk, preferences, context))
    findings.push(...locateFindings(response.findings, chunk, [...existing, ...findings]))
  }
  const final = aiFindingsSchema.parse(await callReview('final', segments, preferences, context))
  findings.push(...locateFindings(final.findings, segments, [...existing, ...findings]))
  return findings
}

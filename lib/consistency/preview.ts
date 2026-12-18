import type { DocumentBlock, Finding, FindingStatus } from './types'

export type PreviewMode = 'original' | 'corrected'

export type SegmentTone = 'plain' | 'issue' | 'manual' | 'accepted' | 'ignored' | 'reference'

export interface PreviewSegment {
  key: string
  text: string
  tone: SegmentTone
  findingId?: string
  locationIndex?: number
}

interface RangeMark {
  start: number
  end: number
  findingId: string
  locationIndex: number
  status: FindingStatus
  replacement: string
}

const TONE_BY_STATUS: Record<FindingStatus, SegmentTone> = {
  pending: 'issue',
  manual_review: 'manual',
  accepted: 'accepted',
  ignored: 'ignored',
  rejected: 'reference',
}

/**
 * Splits one block into plain and marked segments. In original mode, marks show
 * each finding's status over the source text. In corrected mode, accepted
 * findings display their replacement; open and ignored findings keep the source.
 */
export function buildBlockSegments(block: DocumentBlock, findings: Finding[], mode: PreviewMode): PreviewSegment[] {
  const marks: RangeMark[] = []
  for (const finding of findings) {
    finding.locations.forEach((location, locationIndex) => {
      if (location.blockId !== block.id) return
      marks.push({
        start: location.start,
        end: location.end,
        findingId: finding.id,
        locationIndex,
        status: finding.status,
        replacement: location.replacement,
      })
    })
  }
  // A whole-sentence advisory must not hide a smaller accepted correction.
  const accepted = marks.filter((mark) => mark.status === 'accepted')
  const visible = marks.filter((mark) =>
    mark.status === 'accepted' || !accepted.some((edit) => edit.start < mark.end && edit.end > mark.start),
  )
  visible.sort((a, b) => a.start - b.start)

  const segments: PreviewSegment[] = []
  let cursor = 0

  for (const mark of visible) {
    if (mark.start < cursor) continue

    if (mark.start > cursor) {
      segments.push({ key: `${block.id}-plain-${cursor}`, text: block.text.slice(cursor, mark.start), tone: 'plain' })
    }

    const original = block.text.slice(mark.start, mark.end)
    const useReplacement = mode === 'corrected' && mark.status === 'accepted'
    const text = useReplacement ? mark.replacement : original

    segments.push({
      key: `${block.id}-${mark.findingId}-${mark.locationIndex}`,
      text: text === '' ? '\u200b' : text,
      tone: mode === 'corrected' && mark.status === 'rejected' ? 'plain' : TONE_BY_STATUS[mark.status],
      findingId: mark.findingId,
      locationIndex: mark.locationIndex,
    })

    cursor = mark.end
  }

  if (cursor < block.text.length) {
    segments.push({ key: `${block.id}-tail`, text: block.text.slice(cursor), tone: 'plain' })
  }

  return segments
}

import JSZip from 'jszip'
import { istTimestamp } from './format'
import type { DocumentBlock, Finding } from './types'

const WORDPROCESSING_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
const XML_NS = 'http://www.w3.org/XML/1998/namespace'
const DOCUMENT_PART = 'word/document.xml'
const PLAIN_RUN_CHILDREN = new Set(['rPr', 't', 'lastRenderedPageBreak'])

export const CORRECTED_DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'

export class CorrectedDocxError extends Error {}

export interface CorrectedDocxResult {
  blob: Blob
  appliedCount: number
  skippedCount: number
}

interface RequestedEdit {
  start: number
  end: number
  replacement: string
}

/** An edit positioned in the raw w:t text of one paragraph. */
interface RawEdit {
  start: number
  end: number
  replacement: string
  formatting: Element
}

interface TextRun {
  element: Element
  text: string
  start: number
  end: number
  editable: boolean
}

interface Segment {
  text: string
  start: number
  end: number
  run: TextRun
  edit: RawEdit | null
}

interface RevisionContext {
  document: Document
  author: string
  date: string
  nextId: number
}

export function correctedFileName(fileName: string): string {
  return `${fileName.replace(/\.docx$/i, '')}-corrected.docx`
}

/**
 * Writes accepted suggestions into the original .docx as tracked changes. Each
 * edit becomes a w:del of the original text followed by a w:ins of the
 * replacement, so Word shows both and the reviewer can accept or reject them.
 * Paragraph text is matched to the analyzed blocks; anything that cannot be
 * matched safely is left untouched and counted as skipped.
 */
export async function buildCorrectedDocx({
  source,
  blocks,
  findings,
  authorName,
}: {
  source: Blob
  blocks: DocumentBlock[]
  findings: Finding[]
  authorName: string
}): Promise<CorrectedDocxResult> {
  const zip = await JSZip.loadAsync(source)
  const documentPart = zip.file(DOCUMENT_PART)
  if (!documentPart) {
    throw new CorrectedDocxError('The original file has no Word document body.')
  }

  const document = parseDocument(await documentPart.async('string'))
  const revisions: RevisionContext = {
    document,
    author: authorName,
    date: istTimestamp(),
    nextId: nextRevisionId(document),
  }
  const blockByIndex = new Map(blocks.map((block) => [block.index, block]))
  const editsByBlock = groupAcceptedEdits(findings)

  let appliedCount = 0
  let skippedCount = 0
  let nonEmptyIndex = 0

  for (const paragraph of Array.from(document.getElementsByTagNameNS(WORDPROCESSING_NS, 'p'))) {
    const runs = textRuns(paragraph)
    const raw = runs.map((run) => run.text).join('')
    const { text, offsets } = normalizeWithOffsets(raw)
    if (text.length === 0) continue

    const block = blockByIndex.get(nonEmptyIndex)
    nonEmptyIndex += 1
    const requested = block ? (editsByBlock.get(block.id) ?? []) : []
    if (requested.length === 0) continue

    const alignedWithBlock =
      block?.text === text && rawParagraphText(paragraph) === raw && !isNestedParagraph(paragraph)
    if (!alignedWithBlock) {
      skippedCount += requested.length
      continue
    }

    const plan = planRawEdits(requested, text, offsets, runs)
    skippedCount += plan.rejected
    if (plan.edits.length === 0) continue

    appliedCount += plan.edits.length
    rewriteRuns(runs, plan.edits, revisions)
  }

  const serializedBody = new XMLSerializer().serializeToString(document).replace(/^<\?xml[^>]*\?>\s*/, '')
  const serialized = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n${serializedBody}`
  zip.file(DOCUMENT_PART, serialized)
  const blob = await zip.generateAsync({ type: 'blob', mimeType: CORRECTED_DOCX_MIME, compression: 'DEFLATE' })

  return { blob, appliedCount, skippedCount }
}

function parseDocument(xml: string): Document {
  const document = new DOMParser().parseFromString(xml, 'application/xml')
  if (document.getElementsByTagName('parsererror').length > 0) {
    throw new CorrectedDocxError('The Word document XML could not be read.')
  }
  return document
}

/** New revisions must not reuse any w:id already in the document (revisions, bookmarks, comments). */
function nextRevisionId(document: Document): number {
  let highest = 0
  for (const element of Array.from(document.getElementsByTagNameNS(WORDPROCESSING_NS, '*'))) {
    const id = Number(element.getAttributeNS(WORDPROCESSING_NS, 'id'))
    if (Number.isInteger(id) && id > highest) highest = id
  }
  return highest + 1
}

function groupAcceptedEdits(findings: Finding[]): Map<string, RequestedEdit[]> {
  const editsByBlock = new Map<string, RequestedEdit[]>()
  for (const finding of findings) {
    if (finding.status !== 'accepted') continue
    for (const location of finding.locations) {
      const edits = editsByBlock.get(location.blockId) ?? []
      edits.push({ start: location.start, end: location.end, replacement: location.replacement })
      editsByBlock.set(location.blockId, edits)
    }
  }
  return editsByBlock
}

/** Mirrors the whitespace normalization in docx.ts and maps each normalized character to its raw offset. */
function normalizeWithOffsets(raw: string): { text: string; offsets: number[] } {
  let text = ''
  const offsets: number[] = []
  for (const match of raw.matchAll(/\s+|\S/g)) {
    const token = match[0]
    const position = match.index ?? 0
    if (/^\s/.test(token)) {
      if (text.length > 0) {
        text += ' '
        offsets.push(position)
      }
    } else {
      text += token
      offsets.push(position)
    }
  }
  if (text.endsWith(' ')) {
    text = text.slice(0, -1)
    offsets.pop()
  }
  return { text, offsets }
}

function rawParagraphText(paragraph: Element): string {
  return Array.from(paragraph.getElementsByTagNameNS(WORDPROCESSING_NS, 't'))
    .map((node) => node.textContent ?? '')
    .join('')
}

function textRuns(paragraph: Element): TextRun[] {
  let cursor = 0
  return Array.from(paragraph.getElementsByTagNameNS(WORDPROCESSING_NS, 'r'))
    .filter((run) => run.getElementsByTagNameNS(WORDPROCESSING_NS, 't').length > 0)
    .map((run) => {
      const text = Array.from(run.getElementsByTagNameNS(WORDPROCESSING_NS, 't'))
        .map((node) => node.textContent ?? '')
        .join('')
      const start = cursor
      cursor += text.length
      return { element: run, text, start, end: cursor, editable: isEditableRun(run) }
    })
}

function isEditableRun(run: Element): boolean {
  const parentName = run.parentElement?.localName
  if (parentName === 'ins' || parentName === 'del') return false
  return Array.from(run.children).every((child) => PLAIN_RUN_CHILDREN.has(child.localName))
}

/** Paragraphs with nested paragraphs (text boxes) are skipped so their runs are never rewritten twice. */
function isNestedParagraph(paragraph: Element): boolean {
  if (paragraph.getElementsByTagNameNS(WORDPROCESSING_NS, 'p').length > 0) return true
  let ancestor = paragraph.parentElement
  while (ancestor) {
    if (ancestor.namespaceURI === WORDPROCESSING_NS && ancestor.localName === 'p') return true
    ancestor = ancestor.parentElement
  }
  return false
}

function planRawEdits(
  requested: RequestedEdit[],
  text: string,
  offsets: number[],
  runs: TextRun[],
): { edits: RawEdit[]; rejected: number } {
  const candidates: RawEdit[] = []
  let rejected = 0

  for (const edit of requested) {
    const original = text.slice(edit.start, edit.end)
    if (original === edit.replacement) continue
    if (edit.start < 0 || edit.start >= edit.end || edit.end > text.length) {
      rejected += 1
      continue
    }

    const start = offsets[edit.start]
    const end = offsets[edit.end - 1] + 1
    const covered = runs.filter((run) => run.start < end && run.end > start)
    if (covered.length === 0 || covered.some((run) => !run.editable)) {
      rejected += 1
      continue
    }
    candidates.push({ start, end, replacement: edit.replacement, formatting: covered[0].element })
  }

  candidates.sort((a, b) => a.start - b.start)
  const edits: RawEdit[] = []
  for (const candidate of candidates) {
    const previous = edits[edits.length - 1]
    if (previous && candidate.start < previous.end) {
      rejected += 1
      continue
    }
    edits.push(candidate)
  }

  return { edits, rejected }
}

function rewriteRuns(runs: TextRun[], edits: RawEdit[], revisions: RevisionContext) {
  const affected = runs.filter((run) => edits.some((edit) => edit.start < run.end && edit.end > run.start))

  for (const run of affected) {
    const parent = run.element.parentNode
    if (!parent) continue

    const nodes: Element[] = []
    for (const segment of segmentRun(run, edits)) {
      if (!segment.edit) {
        nodes.push(createRun(revisions, segment.run.element, 't', segment.text))
        continue
      }

      const deletion = createRun(revisions, segment.run.element, 'delText', segment.text)
      nodes.push(createRevision(revisions, 'del', deletion))
      const edit = segment.edit
      if (segment.end === edit.end && edit.replacement) {
        const insertion = createRun(revisions, edit.formatting, 't', edit.replacement)
        nodes.push(createRevision(revisions, 'ins', insertion))
      }
    }

    for (const node of nodes) {
      parent.insertBefore(node, run.element)
    }
    parent.removeChild(run.element)
  }
}

function segmentRun(run: TextRun, edits: RawEdit[]): Segment[] {
  const boundaries = new Set<number>([run.start, run.end])
  for (const edit of edits) {
    if (edit.start > run.start && edit.start < run.end) boundaries.add(edit.start)
    if (edit.end > run.start && edit.end < run.end) boundaries.add(edit.end)
  }

  const points = [...boundaries].sort((a, b) => a - b)
  const segments: Segment[] = []
  for (let index = 0; index < points.length - 1; index += 1) {
    const start = points[index]
    const end = points[index + 1]
    const edit = edits.find((candidate) => start >= candidate.start && end <= candidate.end) ?? null
    segments.push({ text: run.text.slice(start - run.start, end - run.start), start, end, run, edit })
  }
  return segments
}

function createRun(
  revisions: RevisionContext,
  formatting: Element,
  textTag: 't' | 'delText',
  text: string,
): Element {
  const { document } = revisions
  const run = document.createElementNS(WORDPROCESSING_NS, 'w:r')
  const properties = Array.from(formatting.children).find((child) => child.localName === 'rPr')
  if (properties) run.appendChild(properties.cloneNode(true))

  const textNode = document.createElementNS(WORDPROCESSING_NS, `w:${textTag}`)
  textNode.setAttributeNS(XML_NS, 'xml:space', 'preserve')
  textNode.textContent = text
  run.appendChild(textNode)
  return run
}

function createRevision(revisions: RevisionContext, kind: 'ins' | 'del', child: Element): Element {
  const revision = revisions.document.createElementNS(WORDPROCESSING_NS, `w:${kind}`)
  revision.setAttributeNS(WORDPROCESSING_NS, 'w:id', String(revisions.nextId))
  revision.setAttributeNS(WORDPROCESSING_NS, 'w:author', revisions.author)
  revision.setAttributeNS(WORDPROCESSING_NS, 'w:date', revisions.date)
  revisions.nextId += 1
  revision.appendChild(child)
  return revision
}

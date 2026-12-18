import JSZip from 'jszip'
import { istTimestamp } from './format'
import type { ExtractedDocument, ParagraphContext } from './types'

const MAX_DOCX_MB = 100
export const MAX_DOCX_BYTES = MAX_DOCX_MB * 1024 * 1024
const WORDPROCESSING_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
const EXTENDED_PROPERTIES_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/extended-properties'

export class DocumentUploadError extends Error {}

function parseXml(xml: string): Document {
  const doc = new DOMParser().parseFromString(xml, 'application/xml')
  if (doc.getElementsByTagName('parsererror').length > 0) {
    throw new DocumentUploadError('The file contains malformed Word XML and could not be read.')
  }
  return doc
}

function paragraphText(paragraph: Element): string {
  const runs = Array.from(paragraph.getElementsByTagNameNS(WORDPROCESSING_NS, 't'))
  return runs.map((run) => run.textContent ?? '').join('')
}

function paragraphContext(paragraph: Element): ParagraphContext {
  let ancestor = paragraph.parentElement
  while (ancestor) {
    if (ancestor.namespaceURI === WORDPROCESSING_NS && ancestor.localName === 'tbl') return { kind: 'table' }
    ancestor = ancestor.parentElement
  }
  const properties = Array.from(paragraph.children).find((child) => child.namespaceURI === WORDPROCESSING_NS && child.localName === 'pPr')
  const style = properties?.getElementsByTagNameNS(WORDPROCESSING_NS, 'pStyle')[0]?.getAttributeNS(WORDPROCESSING_NS, 'val') ?? ''
  const outline = properties?.getElementsByTagNameNS(WORDPROCESSING_NS, 'outlineLvl')[0]?.getAttributeNS(WORDPROCESSING_NS, 'val')
  if (/caption/i.test(style)) return { kind: 'caption' }
  const heading = style.match(/^heading\s*([1-9])$/i)
  if (heading) return { kind: 'heading', headingLevel: Number(heading[1]) }
  if (outline !== undefined && outline !== null && /^[0-8]$/.test(outline)) return { kind: 'heading', headingLevel: Number(outline) + 1 }
  if (/^(title|subtitle)$/i.test(style)) return { kind: 'heading' }
  return { kind: 'paragraph' }
}

function readPageCount(zip: JSZip): Promise<number | null> {
  const properties = zip.file('docProps/app.xml')
  if (!properties) return Promise.resolve(null)

  return properties.async('string').then((xml) => {
    const pages = parseXml(xml).getElementsByTagNameNS(EXTENDED_PROPERTIES_NS, 'Pages')[0]
    const value = Number.parseInt(pages?.textContent ?? '', 10)
    return Number.isFinite(value) && value > 0 ? value : null
  })
}

/**
 * Reads a .docx in the browser: unzips it and collects paragraph text from
 * word/document.xml. Page count comes from document metadata when present; it is
 * not recalculated from layout.
 */
export async function extractDocx(file: File): Promise<ExtractedDocument> {
  if (!/\.docx$/i.test(file.name)) {
    throw new DocumentUploadError(`"${file.name}" is not a .docx file. Upload a Microsoft Word (.docx) document.`)
  }
  if (file.size === 0) {
    throw new DocumentUploadError('The file is empty.')
  }
  if (file.size > MAX_DOCX_BYTES) {
    throw new DocumentUploadError(`The file is larger than ${MAX_DOCX_MB} MB.`)
  }

  let zip: JSZip
  try {
    zip = await JSZip.loadAsync(file)
  } catch {
    throw new DocumentUploadError('The file could not be opened as a .docx package. It may be corrupted or renamed.')
  }

  const documentPart = zip.file('word/document.xml')
  if (!documentPart) {
    throw new DocumentUploadError('This package has no Word document body, so it is not a valid .docx file.')
  }

  const xml = await documentPart.async('string')
  const body = parseXml(xml)
  const extracted = Array.from(body.getElementsByTagNameNS(WORDPROCESSING_NS, 'p'))
    .map((paragraph) => ({ text: paragraphText(paragraph), context: paragraphContext(paragraph) }))
    .filter(({ text }) => Boolean(text.trim()))
  const paragraphs = extracted.map(({ text }) => text)
  const paragraphContexts = extracted.map(({ context }) => context)

  const wordCount = paragraphs.reduce((sum, text) => sum + text.trim().split(/\s+/).length, 0)
  const pageCount = await readPageCount(zip)

  return {
    fileName: file.name,
    fileSizeBytes: file.size,
    wordCount,
    pageCount,
    paragraphs,
    paragraphContexts,
    uploadedAt: istTimestamp(),
    source: file,
  }
}

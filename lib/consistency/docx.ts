import JSZip from 'jszip'
import type { ExtractedDocument } from './types'

export const MAX_DOCX_BYTES = 25 * 1024 * 1024
const WORDPROCESSING_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
const EXTENDED_PROPERTIES_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/extended-properties'
const MAX_STORED_PARAGRAPHS = 500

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
    throw new DocumentUploadError('The file is larger than 25 MB.')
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
  const paragraphs = Array.from(body.getElementsByTagNameNS(WORDPROCESSING_NS, 'p'))
    .map((paragraph) => paragraphText(paragraph).replace(/\s+/g, ' ').trim())
    .filter(Boolean)

  const wordCount = paragraphs.reduce((sum, text) => sum + text.split(' ').length, 0)
  const pageCount = await readPageCount(zip)

  return {
    fileName: file.name,
    fileSizeBytes: file.size,
    wordCount,
    pageCount,
    paragraphs: paragraphs.slice(0, MAX_STORED_PARAGRAPHS),
    uploadedAt: new Date().toISOString(),
  }
}

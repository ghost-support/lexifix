'use client'

import { useId, useState } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { DocumentUploadError, extractDocx, MAX_DOCX_BYTES } from '@/lib/consistency/docx'
import { formatBytes, formatCount, formatDate } from '@/lib/consistency/format'
import { setExtractedDocument, useSession } from '@/lib/consistency/store'

export function UploadPanel() {
  const inputId = useId()
  const errorId = `${inputId}-error`
  const { document: manuscript } = useSession()
  const [error, setError] = useState<string | null>(null)
  const [isReading, setIsReading] = useState(false)

  async function handleFileChange(file: File | undefined) {
    if (!file) return

    setError(null)
    setIsReading(true)
    try {
      await setExtractedDocument(await extractDocx(file))
    } catch (cause) {
      setError(
        cause instanceof DocumentUploadError ? cause.message : 'The file could not be read. Try saving it again as .docx.',
      )
    } finally {
      setIsReading(false)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Manuscript</CardTitle>
        <CardDescription>
          Upload a Word (.docx) file up to {formatBytes(MAX_DOCX_BYTES)}.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <label htmlFor={inputId} className="text-sm font-medium">
          Choose a .docx file
        </label>
        <input
          id={inputId}
          type="file"
          accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          disabled={isReading}
          aria-describedby={error ? errorId : undefined}
          onChange={(event) => void handleFileChange(event.target.files?.[0])}
          className="block w-full text-sm file:mr-4 file:rounded-lg file:border file:border-border file:bg-secondary file:px-3 file:py-1.5 file:font-medium hover:file:bg-muted disabled:opacity-50"
        />

        {isReading && (
          <p role="status" className="text-sm text-muted-foreground">
            Reading document...
          </p>
        )}
        {error && (
          <p id={errorId} role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}

        {manuscript && (
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 rounded-lg bg-muted p-4 text-sm">
            <div className="col-span-2 min-w-0">
              <dt className="text-muted-foreground">File</dt>
              <dd className="font-medium break-all">{manuscript.fileName}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Words</dt>
              <dd className="font-medium">{formatCount(manuscript.wordCount)}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Pages</dt>
              <dd className="font-medium">{manuscript.pageCount ?? 'Not stated in file'}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Size</dt>
              <dd className="font-medium">{formatBytes(manuscript.fileSizeBytes)}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Uploaded</dt>
              <dd className="font-medium">{formatDate(manuscript.uploadedAt)}</dd>
            </div>
          </dl>
        )}
      </CardContent>
    </Card>
  )
}

const numberFormat = new Intl.NumberFormat('en-GB')

export function formatCount(value: number): string {
  return numberFormat.format(value)
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

const IST_OFFSET_MS = (5 * 60 + 30) * 60 * 1000

export function istTimestamp(date = new Date()): string {
  return new Date(date.getTime() + IST_OFFSET_MS).toISOString().replace(/\.\d{3}Z$/, '+05:30')
}

export function formatDate(iso: string): string {
  const formatted = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(iso))
  return `${formatted} IST`
}

export function formatPercent(value: number): string {
  return `${Math.round(value * 100)}%`
}

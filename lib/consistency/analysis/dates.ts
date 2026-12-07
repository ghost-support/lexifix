import type { DateFormatPreference, DocumentBlock, EditorialPreferences, Finding } from '../types'
import { findHits, findingFromHits, groupHits, matchEnd, type Hit } from './blocks'

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]
const MONTH = `(${MONTH_NAMES.join('|')})`
const ORDINAL = '(?:st|nd|rd|th)?'

// UK: "6 December 2026", "6th of December, 2026". US: "December 6, 2026", "December 6th 2026".
const WRITTEN_DATE = new RegExp(
  `\\b(?:(\\d{1,2})${ORDINAL}\\s+(?:of\\s+)?${MONTH}(?:,?\\s+(\\d{4}))?|${MONTH}\\s+(\\d{1,2})${ORDINAL}(?:,?\\s+(\\d{4}))?)(?![\\w])`,
  'g',
)
// "06/12/2026", "6/12/26", "06.12.2026".
const NUMERIC_DATE = /\b(\d{1,2})\/(\d{1,2})\/(\d{4}|\d{2})\b|\b(\d{1,2})\.(\d{1,2})\.(\d{4})\b/g

// In US style the year is followed by a comma when the sentence continues (December 6, 2026, the …).
const CONTINUES_SENTENCE = /^\s+(?!(?:to|through|until|till|and|or)\b)[A-Za-z]/

const STYLE_LABEL: Record<DateFormatPreference, string> = { uk: 'UK', us: 'US' }
const STYLE_EXAMPLE: Record<DateFormatPreference, string> = { uk: '6 December 2026', us: 'December 6, 2026' }

function formatDate(day: number, month: string, year: string | undefined, style: DateFormatPreference): string {
  if (style === 'uk') return `${day} ${month}${year ? ` ${year}` : ''}`
  return `${month} ${day}${year ? `, ${year}` : ''}`
}

function isValidDate(day: number, month: number, year?: string): boolean {
  if (month < 1 || month > 12 || day < 1) return false
  const numericYear = year ? Number(year) : 2000
  const leap = numericYear % 4 === 0 && (numericYear % 100 !== 0 || numericYear % 400 === 0)
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
  return day <= days[month - 1]
}

interface DateHit extends Hit {
  detectedStyle: 'uk' | 'us' | 'numeric'
  invalid?: boolean
}

function writtenDateHits(blocks: DocumentBlock[], style: DateFormatPreference): DateHit[] {
  const detected = new Map<Hit, 'uk' | 'us'>()
  const hits = findHits(blocks, WRITTEN_DATE, (match, block) => {
    const isUk = match[1] !== undefined
    const day = Number(isUk ? match[1] : match[5])
    const month = isUk ? match[2] : match[4]
    const year = isUk ? match[3] : match[6]
    if (!isValidDate(day, MONTH_NAMES.indexOf(month) + 1, year)) {
      return { key: `date_format:invalid:${isUk ? 'uk' : 'us'}:${match[0]}`, suggestion: match[0] }
    }

    let suggestion = formatDate(day, month, year, style)
    const following = block.text.slice(matchEnd(match))
    if (style === 'us' && year && CONTINUES_SENTENCE.test(following)) suggestion += ','
    if (suggestion === match[0]) return null
    return { key: `date_format:${isUk ? 'uk' : 'us'}:${match[0]}`, suggestion }
  })
  for (const hit of hits) detected.set(hit, hit.key.startsWith('date_format:uk') || hit.key.startsWith('date_format:invalid:uk') ? 'uk' : 'us')
  return hits.map((hit) => ({ ...hit, detectedStyle: detected.get(hit) ?? style, invalid: hit.key.startsWith('date_format:invalid:') }))
}

function numericDateHits(blocks: DocumentBlock[], style: DateFormatPreference): DateHit[] {
  const hits = findHits(blocks, NUMERIC_DATE, (match) => {
    const first = Number(match[1] ?? match[4])
    const second = Number(match[2] ?? match[5])
    const year = match[3] ?? match[6]
    // Only rewrite when the order is unambiguous and the year has four digits.
    let day: number | null = null
    let month: number | null = null
    if (first > 12 && second <= 12) [day, month] = [first, second]
    else if (second > 12 && first <= 12) [month, day] = [first, second]
    const canConvert = day !== null && month !== null && year.length === 4 && isValidDate(day, month, year)
    const suggestion = canConvert ? formatDate(day as number, MONTH_NAMES[(month as number) - 1], year, style) : match[0]
    return { key: `date_format:numeric:${match[0]}`, suggestion }
  })
  return hits.map((hit) => ({ ...hit, detectedStyle: 'numeric' as const }))
}

export function buildDateFindings(blocks: DocumentBlock[], preferences: EditorialPreferences): Finding[] {
  const style = preferences.dateFormat
  const label = STYLE_LABEL[style]
  const example = STYLE_EXAMPLE[style]

  const written = groupHits(writtenDateHits(blocks, style)).map((group) => {
    const { detectedStyle, invalid } = group[0] as DateHit
    const isConversion = detectedStyle !== style
    return findingFromHits(group, {
      category: 'date_format',
      subcategory: invalid ? 'Invalid calendar date' : isConversion ? `Convert to ${label} format` : 'Comma and ordinal style',
      explanation: invalid
        ? 'This date is not valid on the calendar. Confirm the intended date before changing it.'
        : isConversion
        ? `Your house style uses the ${label} date format (${example}). This date is written in ${STYLE_LABEL[detectedStyle as DateFormatPreference]} order.`
        : style === 'uk'
          ? `UK dates are written as day, month, year with no ordinal suffix and no comma (${example}).`
          : `US dates are written as month, day, year with no ordinal suffix, a comma after the day, and a comma after the year when the sentence continues (${example}).`,
      suggestion: invalid ? null : undefined,
      status: invalid ? 'manual_review' : 'pending',
      severity: invalid || isConversion ? 'medium' : 'low',
      confidence: invalid ? 0.7 : 0.9,
      details: { kind: 'date_format', preference: style, detectedStyle },
    })
  })

  const numeric = groupHits(numericDateHits(blocks, style)).map((group) => {
    const [first] = group
    const canConvert = first.suggestion !== first.original
    return findingFromHits(group, {
      category: 'date_format',
      subcategory: 'Numeric date',
      explanation: canConvert
        ? `Numeric dates can be misread between UK and US readers. Write it out in the ${label} format (${example}).`
        : `This numeric date could mean different days to UK and US readers. Confirm the intended date and write it out in the ${label} format (${example}).`,
      suggestion: canConvert ? undefined : null,
      status: canConvert ? 'pending' : 'manual_review',
      severity: 'medium',
      confidence: canConvert ? 0.75 : 0.5,
      details: { kind: 'date_format', preference: style, detectedStyle: 'numeric' },
    })
  })

  return [...written, ...numeric]
}

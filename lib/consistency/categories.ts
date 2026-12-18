import type { LucideIcon } from 'lucide-react'
import {
  BadgeCheck,
  CalendarDays,
  CaseUpper,
  Database,
  Hash,
  ListChecks,
  Minus,
  Parentheses,
  SpellCheck,
  Sparkles,
  UserRound,
  WrapText,
} from 'lucide-react'
import type { CategoryId } from './types'

export interface CategoryMeta {
  id: CategoryId
  number: number
  label: string
  description: string
  icon: LucideIcon
}

export const CATEGORIES: CategoryMeta[] = [
  {
    id: 'spelling',
    number: 1,
    label: 'Spelling and US/UK usage',
    description: 'Regional spelling, typos, and incorrect word forms',
    icon: SpellCheck,
  },
  {
    id: 'serial_comma',
    number: 2,
    label: 'Serial comma',
    description: 'List punctuation against your comma preference',
    icon: ListChecks,
  },
  {
    id: 'hyphenation',
    number: 3,
    label: 'Hyphens and en dashes',
    description: 'Compound spellings and numeric ranges',
    icon: Minus,
  },
  {
    id: 'abbreviation',
    number: 4,
    label: 'Abbreviations',
    description: 'Definitions, first use, and frequency thresholds',
    icon: Parentheses,
  },
  {
    id: 'number_format',
    number: 5,
    label: 'Numbers',
    description: 'Number style, units, dates, and times',
    icon: Hash,
  },
  {
    id: 'proper_noun',
    number: 6,
    label: 'Proper nouns',
    description: 'Entity names and web-reference verification',
    icon: BadgeCheck,
  },
  {
    id: 'capitalization',
    number: 7,
    label: 'Capitalization',
    description: 'Inconsistent casing of recurring terms',
    icon: CaseUpper,
  },
  {
    id: 'spacing',
    number: 8,
    label: 'Spacing',
    description: 'Extra, missing, and punctuation-adjacent spaces',
    icon: WrapText,
  },
  {
    id: 'date_format',
    number: 9,
    label: 'Dates',
    description: 'Dates follow your UK or US format, with correct commas',
    icon: CalendarDays,
  },
  {
    id: 'data_usage',
    number: 10,
    label: 'Data agreement',
    description: '"Data" treated as plural with matching verbs',
    icon: Database,
  },
  {
    id: 'first_person',
    number: 11,
    label: 'First person',
    description: 'First-person phrasing such as "our study"',
    icon: UserRound,
  },
  {
    id: 'ai_issues',
    number: 12,
    label: 'AI-Detected Issues',
    description: 'Other in-scope language and document-wide inconsistencies',
    icon: Sparkles,
  },
]

export const CATEGORY_BY_ID = Object.fromEntries(CATEGORIES.map((c) => [c.id, c])) as Record<
  CategoryId,
  CategoryMeta
>

export const CATEGORY_IDS = CATEGORIES.map((c) => c.id)

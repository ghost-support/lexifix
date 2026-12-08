import type { CategoryId, DocumentBlock, EditorialPreferences, Finding } from '../types'
import { buildAbbreviationFindings } from './abbreviations'
import { buildDataUsageFindings, buildFirstPersonFindings } from './academic'
import { buildDateFindings } from './dates'
import { buildNumberFindings } from './numbers'
import { buildSpellingFindings } from './spelling'
import {
  buildCapitalizationFindings,
  buildHyphenationFindings,
  buildSerialCommaFindings,
  buildSpacingFindings,
} from './style'

export { buildBlocks } from './blocks'

export type CategoryRule = (blocks: DocumentBlock[], preferences: EditorialPreferences) => Finding[]

// Proper nouns are not flagged automatically: a name is only reliable once it is verified against a source.
export const CATEGORY_RULES: Record<CategoryId, CategoryRule> = {
  spelling: buildSpellingFindings,
  serial_comma: buildSerialCommaFindings,
  hyphenation: buildHyphenationFindings,
  abbreviation: buildAbbreviationFindings,
  number_format: buildNumberFindings,
  proper_noun: () => [],
  capitalization: buildCapitalizationFindings,
  spacing: buildSpacingFindings,
  date_format: buildDateFindings,
  data_usage: buildDataUsageFindings,
  first_person: buildFirstPersonFindings,
  ai_issues: () => [],
}

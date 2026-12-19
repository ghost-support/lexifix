export type CategoryId =
  | 'spelling'
  | 'serial_comma'
  | 'hyphenation'
  | 'abbreviation'
  | 'number_format'
  | 'proper_noun'
  | 'capitalization'
  | 'spacing'
  | 'date_format'
  | 'data_usage'
  | 'first_person'
  | 'ai_issues'

export type FindingStatus = 'pending' | 'accepted' | 'rejected' | 'ignored' | 'manual_review'

export type SpellingStandard = 'british' | 'american' | 'hybrid_ize'
export type SerialCommaPreference = 'use' | 'omit'
/** UK: 6 December 2026. US: December 6, 2026. */
export type DateFormatPreference = 'uk' | 'us'

export interface EditorialPreferences {
  spelling: SpellingStandard
  serialComma: SerialCommaPreference
  dateFormat: DateFormatPreference
  numberRules: {
    unitsAsNumerals: boolean
    spellOutSentenceStart: boolean
    flagMixedSentences: boolean
  }
}

/** One paragraph of the analyzed document. `index` is zero-based. */
export type ParagraphKind = 'paragraph' | 'heading' | 'caption' | 'table'

export interface ParagraphContext {
  kind: ParagraphKind
  headingLevel?: number
}

export interface DocumentBlock {
  id: string
  index: number
  text: string
  context?: ParagraphContext
}

export interface FindingLocation {
  blockId: string
  start: number
  end: number
  /** Text that replaces the located range when the finding is accepted. */
  replacement: string
}

export interface VariantCount {
  form: string
  count: number
}

export type FindingDetails =
  | { kind: 'ai'; manualReviewRecommended: boolean }
  | {
      kind: 'spelling'
      variety: 'regional' | 'general'
      issueType: string
    }
  | {
      kind: 'serial_comma'
      preference: SerialCommaPreference
    }
  | {
      kind: 'hyphenation'
      variants: VariantCount[]
    }
  | {
      kind: 'abbreviation'
      abbreviation: string
      expandedTerm: string
      issueType: 'below_threshold' | 'undefined' | 'missing_first_definition' | 'ambiguous_definition' | 'repeated_definition'
      abstractCount: number
      mainTextCount: number
      thresholdRule: string
    }
  | {
      kind: 'number_format'
      ruleType: 'spell_out' | 'unit_numeral' | 'sentence_start' | 'time' | 'chicago_mixed'
      ambiguous: boolean
    }
  | {
      kind: 'date_format'
      preference: DateFormatPreference
      detectedStyle: 'uk' | 'us' | 'numeric'
    }
  | {
      kind: 'data_usage'
      issueType: 'singular_verb' | 'singular_determiner'
    }
  | {
      kind: 'first_person'
      pronoun: string
    }
  | {
      kind: 'proper_noun'
      entityType: string
      verification: 'identified' | 'verified' | 'manual_review'
      verifiedName: string | null
      verificationDate: string | null
      sourceUrl: string | null
    }
  | {
      kind: 'capitalization'
      term: string
      variants: VariantCount[]
      excludedContexts: string[]
    }
  | {
      kind: 'spacing'
      spacingType: 'extra_space' | 'missing_space' | 'bracket_spacing' | 'paragraph_edge' | 'dash_spacing'
    }

export interface Finding {
  id: string
  category: CategoryId
  subcategory: string
  original: string
  suggestion: string | null
  explanation: string
  severity: 'low' | 'medium' | 'high'
  /** Confidence from 0 to 1. */
  confidence: number
  status: FindingStatus
  acceptance?: { source: 'category' | 'individual'; previous: FindingStatus }
  locations: FindingLocation[]
  details: FindingDetails
}

export type StageStatus = 'queued' | 'running' | 'complete'

export interface StageProgress {
  status: StageStatus
  percent: number
  detail?: string
}

export interface AnalysisResult {
  findings: Finding[]
  /** The paragraphs the findings were computed from; locations index into these. */
  blocks: DocumentBlock[]
  analyzedWordCount: number
  completedAt: string
  aiReview: { status: 'complete' | 'skipped' | 'failed'; message?: string }
}

export interface AnalysisState {
  status: 'idle' | 'running' | 'complete'
  progress: Record<CategoryId, StageProgress>
  startedAt: string | null
  result: AnalysisResult | null
}

export interface ExtractedDocument {
  fileName: string
  fileSizeBytes: number
  wordCount: number
  pageCount: number | null
  paragraphs: string[]
  paragraphContexts?: ParagraphContext[]
  uploadedAt: string
  /** The original .docx, kept so a corrected copy can be written from it. */
  source: Blob
}

export interface ActiveTarget {
  findingId: string
  locationIndex: number
}

export interface SessionState {
  document: ExtractedDocument | null
  preferences: EditorialPreferences
  analysis: AnalysisState
  activeTarget: ActiveTarget | null
}

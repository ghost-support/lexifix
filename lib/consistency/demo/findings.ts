import type {
  EditorialPreferences,
  Finding,
  FindingLocation,
  SerialCommaPreference,
  SpellingStandard,
  VariantCount,
} from '../types'
import { BLOCK_BY_ID, DEMO_MANUSCRIPT } from './manuscript'

/*
 * Demonstration findings. Every location is resolved against the built-in sample
 * manuscript, so offsets always match the text the preview renders. None of this
 * is produced by analyzing the user's uploaded file.
 */

const STANDARD_LABEL: Record<SpellingStandard, string> = {
  british: 'British English',
  american: 'American English',
  hybrid_ize: 'Hybrid British English (-ize)',
}

function locate(blockId: string, phrase: string, occurrence = 0, replacement = phrase): FindingLocation {
  const block = BLOCK_BY_ID[blockId]
  if (!block) throw new Error(`Unknown demonstration block: ${blockId}`)

  let index = -1
  for (let i = 0; i <= occurrence; i++) {
    index = block.text.indexOf(phrase, index + 1)
    if (index === -1) throw new Error(`Phrase "${phrase}" not found in ${blockId} (occurrence ${occurrence})`)
  }
  return { blockId, start: index, end: index + phrase.length, replacement }
}

function quotedRanges(text: string): Array<[number, number]> {
  const ranges: Array<[number, number]> = []
  let open = -1
  for (let i = 0; i < text.length; i++) {
    if (text[i] !== '"') continue
    if (open === -1) open = i
    else {
      ranges.push([open, i])
      open = -1
    }
  }
  return ranges
}

const isInsideQuote = (ranges: Array<[number, number]>, index: number) =>
  ranges.some(([start, end]) => index > start && index < end)

function matchCase(source: string, target: string): string {
  const isCapitalized = source[0] !== source[0].toLowerCase()
  return isCapitalized ? target[0].toUpperCase() + target.slice(1) : target
}

/* ---------- 1. Spelling: regional variants (preference-driven) ---------- */

const REGIONAL_WORD =
  /\b(?:colou?r|behavio(?:u)?r|cent(?:er|re)|organi[sz](?:e|ed|es|ing|ation|ations)|analy[sz](?:e|ed|ing))\b/gi

const REGIONAL_STEMS: Array<{ pattern: RegExp; forms: Record<SpellingStandard, string> }> = [
  { pattern: /colou?r/i, forms: { british: 'colour', hybrid_ize: 'colour', american: 'color' } },
  { pattern: /behavio(?:u)?r/i, forms: { british: 'behaviour', hybrid_ize: 'behaviour', american: 'behavior' } },
  { pattern: /cent(?:er|re)/i, forms: { british: 'centre', hybrid_ize: 'centre', american: 'center' } },
  { pattern: /organi[sz]/i, forms: { british: 'organis', hybrid_ize: 'organiz', american: 'organiz' } },
  { pattern: /analy[sz]/i, forms: { british: 'analys', hybrid_ize: 'analyz', american: 'analyz' } },
]

function regionalForm(word: string, standard: SpellingStandard): string {
  const stem = REGIONAL_STEMS.find((s) => s.pattern.test(word))
  if (!stem) return word
  return word.replace(stem.pattern, (matched) => matchCase(matched, stem.forms[standard]))
}

function buildRegionalFindings(standard: SpellingStandard): Finding[] {
  const groups = new Map<string, { original: string; suggestion: string; locations: FindingLocation[] }>()

  for (const block of DEMO_MANUSCRIPT) {
    const quotes = quotedRanges(block.text)
    for (const match of block.text.matchAll(REGIONAL_WORD)) {
      const word = match[0]
      const start = match.index ?? 0
      if (isInsideQuote(quotes, start)) continue

      const suggestion = regionalForm(word, standard)
      if (suggestion === word) continue

      const key = word.toLowerCase()
      const group = groups.get(key) ?? { original: word, suggestion, locations: [] }
      group.locations.push({ blockId: block.id, start, end: start + word.length, replacement: suggestion })
      groups.set(key, group)
    }
  }

  return [...groups.entries()].map(([key, group]) => ({
    id: `spelling-regional-${key}`,
    category: 'spelling',
    subcategory: 'Regional spelling',
    original: group.original,
    suggestion: group.suggestion,
    explanation: `Your standard is ${STANDARD_LABEL[standard]}, so "${group.suggestion}" is expected. Words inside quotations are left unchanged.`,
    severity: 'medium',
    confidence: 0.95,
    status: 'pending',
    locations: group.locations,
    details: { kind: 'spelling', variety: 'regional', issueType: 'regional variant' },
  }))
}

/* ---------- 1. Spelling: general errors ---------- */

const GENERAL_SPELLING: Array<{
  id: string
  blockId: string
  phrase: string
  suggestion: string
  issueType: string
  subcategory: string
  explanation: string
  severity: Finding['severity']
  confidence: number
}> = [
  {
    id: 'recieve',
    blockId: 'abstract-body',
    phrase: 'recieve',
    suggestion: 'receive',
    issueType: 'transposed letters',
    subcategory: 'General spelling',
    explanation: 'The letters "ie" and "ei" are transposed. "receive" is the standard spelling in both varieties.',
    severity: 'high',
    confidence: 0.99,
  },
  {
    id: 'accomodate',
    blockId: 'intro-body',
    phrase: 'accomodate',
    suggestion: 'accommodate',
    issueType: 'missing letter',
    subcategory: 'General spelling',
    explanation: 'A letter is missing. The word needs a double "m" and a double "c".',
    severity: 'high',
    confidence: 0.98,
  },
  {
    id: 'neccessary',
    blockId: 'method-tools',
    phrase: 'neccessary',
    suggestion: 'necessary',
    issueType: 'extra letter',
    subcategory: 'General spelling',
    explanation: 'An extra "c" appears. The standard spelling has one "c" and two "s" letters.',
    severity: 'high',
    confidence: 0.98,
  },
  {
    id: 'untill',
    blockId: 'method-body',
    phrase: 'untill',
    suggestion: 'until',
    issueType: 'repeated letter',
    subcategory: 'General spelling',
    explanation: 'The final "l" is repeated. "until" has a single "l".',
    severity: 'medium',
    confidence: 0.97,
  },
  {
    id: 'occured',
    blockId: 'findings-body-2',
    phrase: 'occured',
    suggestion: 'occurred',
    issueType: 'missing letter',
    subcategory: 'General spelling',
    explanation: 'The consonant is doubled before the "-ed" suffix in "occurred".',
    severity: 'high',
    confidence: 0.98,
  },
  {
    id: 'definately',
    blockId: 'findings-body-3',
    phrase: 'definately',
    suggestion: 'definitely',
    issueType: 'incorrect letters',
    subcategory: 'General spelling',
    explanation: 'The vowel in the suffix is incorrect. The standard spelling is "definitely".',
    severity: 'high',
    confidence: 0.99,
  },
  {
    id: 'seperate',
    blockId: 'conclusion-body-1',
    phrase: 'seperate',
    suggestion: 'separate',
    issueType: 'transposed letters',
    subcategory: 'General spelling',
    explanation: 'The vowels "e" and "a" are transposed. The standard spelling is "separate".',
    severity: 'high',
    confidence: 0.99,
  },
  {
    id: 'less-errors',
    blockId: 'findings-body-1',
    phrase: 'less errors',
    suggestion: 'fewer errors',
    issueType: 'incorrect word form',
    subcategory: 'Word form',
    explanation: '"Errors" is countable, so "fewer" is the correct comparative.',
    severity: 'medium',
    confidence: 0.9,
  },
  {
    id: 'affect',
    blockId: 'findings-body-2',
    phrase: 'affect',
    suggestion: 'effect',
    issueType: 'incorrect word form',
    subcategory: 'Word form',
    explanation: 'Here "positive" modifies a noun, so "effect" (the result) fits better than the verb "affect".',
    severity: 'medium',
    confidence: 0.84,
  },
  {
    id: 'proof-reading',
    blockId: 'findings-body-2',
    phrase: 'proof reading',
    suggestion: 'proofreading',
    issueType: 'recurring variant',
    subcategory: 'Recurring variant',
    explanation: 'The same activity is written as "proofreading" elsewhere in the document. Group the variants under one form.',
    severity: 'low',
    confidence: 0.86,
  },
]

function buildGeneralSpellingFindings(): Finding[] {
  return GENERAL_SPELLING.map((item) => ({
    id: `spelling-${item.id}`,
    category: 'spelling',
    subcategory: item.subcategory,
    original: item.phrase,
    suggestion: item.suggestion,
    explanation: item.explanation,
    severity: item.severity,
    confidence: item.confidence,
    status: 'pending',
    locations: [locate(item.blockId, item.phrase, 0, item.suggestion)],
    details: { kind: 'spelling', variety: 'general', issueType: item.issueType },
  }))
}

/* ---------- 2. Serial comma ---------- */

const SERIAL_CANDIDATES = [
  {
    id: 'method',
    blockId: 'method-body',
    list: 'manuscripts, style guides and proofing logs',
    anchor: 'guides and',
    oxford: false,
  },
  {
    id: 'intro',
    blockId: 'intro-body',
    list: 'a heading, how to organize a list, and how to write a date',
    anchor: 'list, and how',
    oxford: true,
  },
  {
    id: 'findings',
    blockId: 'findings-body-1',
    list: 'tracked changes, comments and revisions',
    anchor: 'comments and',
    oxford: false,
  },
]

function buildSerialCommaFindings(preference: SerialCommaPreference): Finding[] {
  return SERIAL_CANDIDATES.filter((candidate) => (preference === 'use' ? !candidate.oxford : candidate.oxford)).map(
    (candidate) => {
      const replacement =
        preference === 'use' ? candidate.anchor.replace(' and', ', and') : candidate.anchor.replace(', and', ' and')
      return {
        id: `serial-${candidate.id}`,
        category: 'serial_comma',
        subcategory: preference === 'use' ? 'Missing serial comma' : 'Extra serial comma',
        original: candidate.anchor,
        suggestion: replacement,
        explanation:
          preference === 'use'
            ? `This three-item list ("${candidate.list}") has no comma before "and". Your preference is to use the serial comma, which keeps the final items distinct.`
            : `Your preference is to omit the serial comma. The list "${candidate.list}" can drop it without changing its meaning.`,
        severity: 'low',
        confidence: 0.88,
        status: 'pending',
        locations: [locate(candidate.blockId, candidate.anchor, 0, replacement)],
        details: { kind: 'serial_comma', preference },
      } satisfies Finding
    },
  )
}

/* ---------- 3. Hyphenation ---------- */

function buildHyphenationFindings(): Finding[] {
  return [
    {
      id: 'hyphen-nondisclosure',
      category: 'hyphenation',
      subcategory: 'Compound word',
      original: 'non-disclosure',
      suggestion: 'nondisclosure',
      explanation:
        'Both forms appear in the same clause group. "nondisclosure" is listed in common dictionaries; confirm the house form before accepting.',
      severity: 'low',
      confidence: 0.72,
      status: 'pending',
      locations: [
        locate('findings-body-4', 'non-disclosure', 0, 'nondisclosure'),
        locate('findings-body-4', 'nondisclosure', 0, 'nondisclosure'),
      ],
      details: {
        kind: 'hyphenation',
        variants: [
          { form: 'non-disclosure', count: 1 },
          { form: 'nondisclosure', count: 1 },
        ],
      },
    },
    {
      id: 'hyphen-decision-making',
      category: 'hyphenation',
      subcategory: 'Compound noun',
      original: 'Decision making',
      suggestion: 'Decision-making',
      explanation:
        'The phrase is used as a noun in both places. Context supports either form, so the variants are grouped; choose one for consistency.',
      severity: 'low',
      confidence: 0.66,
      status: 'pending',
      locations: [
        locate('findings-body-3', 'Decision making', 0, 'Decision-making'),
        locate('findings-body-3', 'Decision-making', 0, 'Decision-making'),
      ],
      details: {
        kind: 'hyphenation',
        variants: [
          { form: 'Decision making', count: 1 },
          { form: 'Decision-making', count: 1 },
        ],
      },
    },
    {
      id: 'hyphen-email',
      category: 'hyphenation',
      subcategory: 'Common expression',
      original: 'e-mail',
      suggestion: 'email',
      explanation:
        'The prefixed form "e-mail" and the closed form "email" both appear. Most current style guides prefer "email".',
      severity: 'low',
      confidence: 0.9,
      status: 'pending',
      locations: [
        locate('findings-body-3', 'email', 0, 'email'),
        locate('findings-body-4', 'e-mail', 0, 'email'),
      ],
      details: {
        kind: 'hyphenation',
        variants: [
          { form: 'email', count: 1 },
          { form: 'e-mail', count: 1 },
        ],
      },
    },
    {
      id: 'hyphen-coauthor',
      category: 'hyphenation',
      subcategory: 'Prefix',
      original: 'co-authors',
      suggestion: 'coauthors',
      explanation:
        'The prefix "co-" appears both hyphenated and closed. Group the variants and keep one form across the document.',
      severity: 'low',
      confidence: 0.78,
      status: 'pending',
      locations: [
        locate('findings-body-3', 'co-authors', 0, 'coauthors'),
        locate('findings-body-3', 'coauthors', 0, 'coauthors'),
      ],
      details: {
        kind: 'hyphenation',
        variants: [
          { form: 'co-authors', count: 1 },
          { form: 'coauthors', count: 1 },
        ],
      },
    },
  ]
}

/* ---------- 4. Abbreviations ---------- */

function countInDocument(term: RegExp, scope: 'abstract' | 'main'): number {
  return DEMO_MANUSCRIPT.filter((block) =>
    scope === 'abstract' ? block.sectionId === 'abstract' : block.sectionId !== 'abstract',
  ).reduce((sum, block) => sum + (block.text.match(new RegExp(term.source, 'gi'))?.length ?? 0), 0)
}

function buildAbbreviationFindings(): Finding[] {
  const ocrMain = countInDocument(/Optical Character Recognition/, 'main')
  const llmMain = countInDocument(/large language model/, 'main')
  const arMain = countInDocument(/automated review/, 'main')

  return [
    {
      id: 'abbr-ocr',
      category: 'abbreviation',
      subcategory: 'Below frequency threshold',
      original: 'Optical Character Recognition (OCR)',
      suggestion: 'Optical Character Recognition throughout',
      explanation: `The expanded term appears ${ocrMain} time(s) in the main text, below the threshold of three. Use the full term throughout instead of defining the abbreviation.`,
      severity: 'medium',
      confidence: 0.91,
      status: 'pending',
      locations: [
        locate('method-tools', 'Optical Character Recognition (OCR)', 0, 'Optical Character Recognition'),
        locate('method-tools', 'OCR text', 0, 'Optical Character Recognition text'),
      ],
      details: {
        kind: 'abbreviation',
        abbreviation: 'OCR',
        expandedTerm: 'Optical Character Recognition',
        issueType: 'below_threshold',
        abstractCount: countInDocument(/Optical Character Recognition/, 'abstract'),
        mainTextCount: ocrMain,
        thresholdRule: 'Abstract: 2 occurrences, or main text: 3 occurrences',
      },
    },
    {
      id: 'abbr-llm',
      category: 'abbreviation',
      subcategory: 'Below frequency threshold',
      original: 'large language model (LLM)',
      suggestion: 'large language model',
      explanation: `The expanded term appears ${llmMain} time in the main text, below the threshold of three. Remove the abbreviation and use the full term.`,
      severity: 'medium',
      confidence: 0.89,
      status: 'pending',
      locations: [
        locate('findings-body-1', 'large language model (LLM)', 0, 'large language model'),
        locate('findings-body-1', 'the LLM output', 0, 'the large language model output'),
      ],
      details: {
        kind: 'abbreviation',
        abbreviation: 'LLM',
        expandedTerm: 'large language model',
        issueType: 'below_threshold',
        abstractCount: countInDocument(/large language model/, 'abstract'),
        mainTextCount: llmMain,
        thresholdRule: 'Abstract: 2 occurrences, or main text: 3 occurrences',
      },
    },
    {
      id: 'abbr-ar',
      category: 'abbreviation',
      subcategory: 'Undefined in section',
      original: 'AR tool',
      suggestion: 'automated review (AR) tool',
      explanation: `The Conclusion uses "AR" without defining it. The expanded term meets the threshold (${arMain} main-text occurrences), so define it at its first occurrence in this section.`,
      severity: 'medium',
      confidence: 0.93,
      status: 'pending',
      locations: [locate('conclusion-body-1', 'AR tool', 0, 'automated review (AR) tool')],
      details: {
        kind: 'abbreviation',
        abbreviation: 'AR',
        expandedTerm: 'automated review',
        issueType: 'undefined_in_section',
        abstractCount: countInDocument(/automated review/, 'abstract'),
        mainTextCount: arMain,
        thresholdRule: 'Abstract: 2 occurrences, or main text: 3 occurrences',
      },
    },
  ]
}

/* ---------- 5. Numbers ---------- */

function buildNumberFindings(prefs: EditorialPreferences): Finding[] {
  const { unitsAsNumerals, dateTimeConventions, flagMixedSentences } = prefs.numberRules
  const findings: Finding[] = [
    {
      id: 'number-proofreaders',
      category: 'number_format',
      subcategory: 'Spell out 0–9',
      original: '4 proofreaders',
      suggestion: 'four proofreaders',
      explanation: 'Numbers from zero to nine are spelled out in your standard.',
      severity: 'low',
      confidence: 0.95,
      status: 'pending',
      locations: [locate('method-body', '4 proofreaders', 0, 'four proofreaders')],
      details: { kind: 'number_format', ruleType: 'spell_out', ambiguous: false },
    },
    {
      id: 'number-three-weeks',
      category: 'number_format',
      subcategory: 'Spell out 0–9',
      original: '3 weeks',
      suggestion: 'three weeks',
      explanation: 'A single-digit duration is spelled out in the abstract.',
      severity: 'low',
      confidence: 0.94,
      status: 'pending',
      locations: [locate('abstract-body', '3 weeks', 0, 'three weeks')],
      details: { kind: 'number_format', ruleType: 'spell_out', ambiguous: false },
    },
  ]

  if (flagMixedSentences) {
    findings.push({
      id: 'number-mixed-sentence',
      category: 'number_format',
      subcategory: 'Mixed single and double digits',
      original: '12 editors',
      suggestion: null,
      explanation:
        'This sentence mixes single- and double-digit numbers. Chicago-style rules would usually treat them differently, but the right choice depends on the house rule, so it is flagged for manual review rather than changed.',
      severity: 'medium',
      confidence: 0.6,
      status: 'manual_review',
      locations: [locate('method-body', '12 editors', 0, '12 editors')],
      details: { kind: 'number_format', ruleType: 'chicago_mixed', ambiguous: true },
    })
  }

  if (unitsAsNumerals) {
    findings.push({
      id: 'number-minutes',
      category: 'number_format',
      subcategory: 'Units use numerals',
      original: 'eight minutes',
      suggestion: '8 minutes',
      explanation: 'Measurements use numerals before units, even when the number is between zero and nine.',
      severity: 'low',
      confidence: 0.92,
      status: 'pending',
      locations: [locate('method-body', 'eight minutes', 0, '8 minutes')],
      details: { kind: 'number_format', ruleType: 'unit_numeral', ambiguous: false },
    })
  }

  if (dateTimeConventions) {
    findings.push(
      {
        id: 'number-date',
        category: 'number_format',
        subcategory: 'Date format',
        original: '5th March',
        suggestion: '5 March',
        explanation: 'Day-month dates in running text drop the ordinal suffix in this house style.',
        severity: 'low',
        confidence: 0.87,
        status: 'pending',
        locations: [locate('findings-body-3', '5th March', 0, '5 March')],
        details: { kind: 'number_format', ruleType: 'date', ambiguous: false },
      },
      {
        id: 'number-time',
        category: 'number_format',
        subcategory: 'Time format',
        original: '9am',
        suggestion: '9 a.m.',
        explanation: 'Times use a space and lowercase a.m. or p.m. with periods.',
        severity: 'low',
        confidence: 0.85,
        status: 'pending',
        locations: [locate('findings-body-3', '9am', 0, '9 a.m.')],
        details: { kind: 'number_format', ruleType: 'time', ambiguous: false },
      },
    )
  }

  return findings
}

/* ---------- 6. Proper nouns and entities (unverified demonstration records) ---------- */

function buildEntityFindings(): Finding[] {
  return [
    {
      id: 'entity-oxford-up',
      category: 'proper_noun',
      subcategory: 'Verified name',
      original: 'Oxford university press',
      suggestion: 'Oxford University Press',
      explanation:
        'Demonstration record: the organization name was marked verified against an official publisher source. No live web lookup was performed in this build.',
      severity: 'medium',
      confidence: 0.96,
      status: 'pending',
      locations: [locate('intro-body', 'Oxford university press', 0, 'Oxford University Press')],
      details: {
        kind: 'proper_noun',
        entityType: 'Organization',
        verification: 'verified',
        verifiedName: 'Oxford University Press',
        verificationDate: '2026-12-06',
        sourceUrl: 'https://global.oup.com/',
      },
    },
    {
      id: 'entity-meridian',
      category: 'proper_noun',
      subcategory: 'Unverifiable entity',
      original: 'Meridian Press Guild',
      suggestion: null,
      explanation:
        'Demonstration record: no official source could be confirmed for this name. Mark it for manual review and confirm the organization before publishing.',
      severity: 'medium',
      confidence: 0.4,
      status: 'manual_review',
      locations: [locate('method-body', 'Meridian Press Guild', 0)],
      details: {
        kind: 'proper_noun',
        entityType: 'Organization',
        verification: 'manual_review',
        verifiedName: null,
        verificationDate: null,
        sourceUrl: null,
      },
    },
    {
      id: 'entity-grammarly',
      category: 'proper_noun',
      subcategory: 'Brand capitalization',
      original: 'grammarly',
      suggestion: 'Grammarly',
      explanation:
        'Demonstration record: identified as a software brand, not yet verified. The brand is normally written with a capital G.',
      severity: 'low',
      confidence: 0.7,
      status: 'pending',
      locations: [locate('findings-body-2', 'grammarly', 0, 'Grammarly')],
      details: {
        kind: 'proper_noun',
        entityType: 'Software product',
        verification: 'identified',
        verifiedName: null,
        verificationDate: null,
        sourceUrl: null,
      },
    },
    {
      id: 'entity-chicago-manual',
      category: 'proper_noun',
      subcategory: 'Publication title',
      original: 'Chicago Manual of Style',
      suggestion: 'The Chicago Manual of Style',
      explanation:
        'Publication titles can keep their official form. Review manually before adding the article, because the title styling may be intentional.',
      severity: 'low',
      confidence: 0.55,
      status: 'manual_review',
      locations: [locate('conclusion-body-2', 'Chicago Manual of Style', 0, 'The Chicago Manual of Style')],
      details: {
        kind: 'proper_noun',
        entityType: 'Publication',
        verification: 'manual_review',
        verifiedName: null,
        verificationDate: null,
        sourceUrl: null,
      },
    },
  ]
}

/* ---------- 7. Capitalization ---------- */

function variantCounts(term: RegExp): VariantCount[] {
  const counts = new Map<string, number>()
  for (const block of DEMO_MANUSCRIPT) {
    if (block.kind !== 'paragraph') continue
    for (const match of block.text.matchAll(new RegExp(term.source, 'gi'))) {
      counts.set(match[0], (counts.get(match[0]) ?? 0) + 1)
    }
  }
  return [...counts].map(([form, count]) => ({ form, count }))
}

function buildCapitalizationFindings(): Finding[] {
  return [
    {
      id: 'capitalization-artificial-intelligence',
      category: 'capitalization',
      subcategory: 'Inconsistent casing',
      original: 'Artificial Intelligence',
      suggestion: 'artificial intelligence',
      explanation:
        'Mid-sentence, this is a common noun, so the lowercase form matches the body text. Title case is kept for headings, which were excluded from this check.',
      severity: 'low',
      confidence: 0.82,
      status: 'pending',
      locations: [
        locate('conclusion-body-1', 'Artificial Intelligence', 0, 'artificial intelligence'),
        locate('conclusion-body-1', 'Artificial Intelligence', 1, 'artificial intelligence'),
      ],
      details: {
        kind: 'capitalization',
        term: 'artificial intelligence',
        variants: variantCounts(/artificial intelligence/),
        excludedContexts: ['Heading: "2.1 Artificial Intelligence Tools" (title case by heading convention)'],
      },
    },
    {
      id: 'capitalization-style-guide',
      category: 'capitalization',
      subcategory: 'Possible formal title',
      original: 'Style Guide',
      suggestion: 'style guide',
      explanation:
        'Capitalized once, lowercase elsewhere. It may be the formal title of a document. Confirm before changing it, so it is flagged for manual review.',
      severity: 'low',
      confidence: 0.5,
      status: 'manual_review',
      locations: [locate('intro-body', 'Style Guide', 0, 'style guide')],
      details: {
        kind: 'capitalization',
        term: 'style guide',
        variants: variantCounts(/style guides?/),
        excludedContexts: [],
      },
    },
  ]
}

/* ---------- 8. Spacing ---------- */

function buildSpacingFindings(): Finding[] {
  return [
    {
      id: 'spacing-extra-space',
      category: 'spacing',
      subcategory: 'Extra space',
      original: '  (two spaces)',
      suggestion: ' (one space)',
      explanation: 'Two consecutive spaces appear before "managing editor".',
      severity: 'low',
      confidence: 0.99,
      status: 'pending',
      locations: [locate('findings-body-3', '  ', 0, ' ')],
      details: { kind: 'spacing', spacingType: 'extra_space' },
    },
    {
      id: 'spacing-missing-after-period',
      category: 'spacing',
      subcategory: 'Missing space',
      original: '.Next',
      suggestion: '. Next',
      explanation: 'A sentence starts directly after a period with no space.',
      severity: 'medium',
      confidence: 0.98,
      status: 'pending',
      locations: [locate('findings-body-1', '.Next', 0, '. Next')],
      details: { kind: 'spacing', spacingType: 'missing_space' },
    },
    {
      id: 'spacing-brackets',
      category: 'spacing',
      subcategory: 'Bracket spacing',
      original: '( see Table 1 )',
      suggestion: '(see Table 1)',
      explanation: 'Parenthetical text is set tight to the brackets in this style.',
      severity: 'low',
      confidence: 0.9,
      status: 'pending',
      locations: [locate('findings-body-1', '( see Table 1 )', 0, '(see Table 1)')],
      details: { kind: 'spacing', spacingType: 'bracket_spacing' },
    },
    {
      id: 'spacing-word-joined',
      category: 'spacing',
      subcategory: 'Missing space within words',
      original: 'Thisis',
      suggestion: 'This is',
      explanation: 'Two words are joined into one. Insert a space between them.',
      severity: 'high',
      confidence: 0.97,
      status: 'pending',
      locations: [locate('conclusion-body-1', 'Thisis', 0, 'This is')],
      details: { kind: 'spacing', spacingType: 'missing_space' },
    },
    {
      id: 'spacing-paragraph-edge',
      category: 'spacing',
      subcategory: 'Paragraph-edge space',
      original: ' (leading space)',
      suggestion: '',
      explanation: 'The paragraph begins with a stray space before the first word.',
      severity: 'low',
      confidence: 0.99,
      status: 'pending',
      locations: [locate('conclusion-body-1', ' ', 0, '')],
      details: { kind: 'spacing', spacingType: 'paragraph_edge' },
    },
    {
      id: 'spacing-dash',
      category: 'spacing',
      subcategory: 'Dash spacing',
      original: '--',
      suggestion: '–',
      explanation: 'Two hyphens are used in place of a spaced en dash in this document.',
      severity: 'low',
      confidence: 0.88,
      status: 'pending',
      locations: [
        locate('findings-body-1', '--', 0, '–'),
        locate('findings-body-1', '--', 1, '–'),
      ],
      details: { kind: 'spacing', spacingType: 'dash_spacing' },
    },
  ]
}

/* ---------- Assembly ---------- */

export function buildDemonstrationFindings(preferences: EditorialPreferences): Finding[] {
  return [
    ...buildRegionalFindings(preferences.spelling),
    ...buildGeneralSpellingFindings(),
    ...buildSerialCommaFindings(preferences.serialComma),
    ...buildHyphenationFindings(),
    ...buildAbbreviationFindings(),
    ...buildNumberFindings(preferences),
    ...buildEntityFindings(),
    ...buildCapitalizationFindings(),
    ...buildSpacingFindings(),
  ]
}

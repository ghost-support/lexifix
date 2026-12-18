import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { consistencyApi } from '../api/client'
import { buildBlockSegments } from '../preview'
import type { EditorialPreferences } from '../types'
import { buildBlocks, CATEGORY_RULES } from './index'

const preferences: EditorialPreferences = {
  spelling: 'british', serialComma: 'use', dateFormat: 'uk',
  numberRules: { unitsAsNumerals: true, spellOutSentenceStart: true, flagMixedSentences: false },
}

function review(text: string, settings: Partial<EditorialPreferences> = {}) {
  return consistencyApi.runAnalysis({
    paragraphs: text.split('\n'), wordCount: text.split(/\s+/).length, includeAi: false,
    preferences: { ...preferences, ...settings },
  }, () => {})
}

test('reviews all seven topics locally with intact block offsets and no AI calls', async (t) => {
  const network = t.mock.method(globalThis, 'fetch', () => { throw new Error('Offline') })
  const result = await review([
    'Teh reseach covered color, flavor and behavior.',
    'See pages 3-7. We enrolled 4 participants.',
    'We used Machine Learning models. We evaluated machine learning systems.',
    'Internet of Things (IoT) devices were examined.',
    'References', 'Teh color, flavor and behavior. 5 items.',
  ].join('\n'))
  assert.equal(network.mock.callCount(), 0)
  assert.equal(result.aiReview.status, 'skipped')
  assert.equal(result.blocks.length, 6)
  const { findings } = result
  assert.equal(new Set(findings.map((finding) => finding.id)).size, findings.length)
  for (const subcategory of ['General spelling', 'Possible misspelling', 'Regional spelling',
    'Missing serial comma', 'En dash in a number range', 'Inconsistent capitalization',
    'Below frequency threshold', 'Spell out 0–9']) {
    assert.ok(findings.some((finding) => finding.subcategory === subcategory), subcategory)
  }
  for (const finding of findings) {
    for (const location of finding.locations) {
      const block = result.blocks.find((item) => item.id === location.blockId)!
      assert.ok(block.index < 4)
      assert.equal(block.text.slice(location.start, location.end), finding.original)
    }
  }
  const accepted = findings.map((finding) => ({ ...finding, status: 'accepted' as const }))
  const corrected = buildBlockSegments(result.blocks[0], accepted, 'corrected').map((part) => part.text).join('')
  assert.equal(corrected, 'The research covered colour, flavour, and behaviour.')
})

test('preserves case and distinguishes -ize from -yse and the noun analyses', () => {
  const blocks = buildBlocks(['COLOR Color organize analyze analyses grey travelling.'])
  const fixes = (spelling: EditorialPreferences['spelling']) =>
    CATEGORY_RULES.spelling(blocks, { ...preferences, spelling }).flatMap((f) => f.locations.map((l) => l.replacement))
  assert.deepEqual(fixes('british'), ['COLOUR', 'Colour', 'organise', 'analyse'])
  assert.deepEqual(fixes('hybrid_ize'), ['COLOUR', 'Colour', 'analyse'])
  assert.deepEqual(fixes('american'), ['gray', 'traveling'])
})

test('protects quoted examples, URLs, email addresses and DOIs', async () => {
  const result = await review('“Teh color 2-4” ‘recieve’ https://example.org/color/teh color@example.org 10.1234/color')
  assert.deepEqual(result.findings, [])
})

test('handles longer lists, or, both preferences and introductory clauses', () => {
  const text = 'Red, bright forest green or blue. A, B, C and D. X, Y, and Z. However, we ate and slept. If ready, start and finish. We offered help, such as hints and questions. Feedback matters, so teachers and students meet.'
  const blocks = buildBlocks([text])
  assert.deepEqual(CATEGORY_RULES.serial_comma(blocks, preferences).map((f) => f.suggestion), [', or', ', and'])
  assert.deepEqual(CATEGORY_RULES.serial_comma(blocks, { ...preferences, serialComma: 'omit' }).map((f) => f.suggestion), [' and'])
})

test('distinguishes ranges from identifiers, subtraction, dates and compounds', () => {
  const blocks = buildBlocks(['Pages 3 - 7 and 2018—2020. 4–8, 2024-02-03, COVID-19, x = 3 - 5, long–term.'])
  assert.deepEqual(CATEGORY_RULES.hyphenation(blocks, preferences).map((f) => f.suggestion), ['3–7', '2018–2020', 'long-term'])
  assert.deepEqual(CATEGORY_RULES.number_format(blocks, preferences), [])
})

test('checks single terms without counting headings, quotations or sentence openings', () => {
  const blocks = buildBlocks(['Learning', 'Learning helps. We study learning and “Learning”. We value Learning.'],
    [{ kind: 'heading' }, { kind: 'paragraph' }])
  assert.deepEqual(CATEGORY_RULES.capitalization(blocks, preferences).map((f) => f.suggestion), ['learning'])
})

test('handles dates, units, compound numbers and manual reviews without hiding accepted edits', async () => {
  const { findings } = await review('6 December 2026 was cold. We ran 2 km in twenty-one minutes and rested for five minutes.')
  assert.deepEqual(findings.filter((f) => f.category === 'number_format').map((f) => f.suggestion), ['5'])
  const mixed = await review('We used 3 tools and twelve samples.', {
    numberRules: { ...preferences.numberRules, flagMixedSentences: true },
  })
  const decisions = mixed.findings.map((f) => f.suggestion ? { ...f, status: 'accepted' as const } : f)
  assert.equal(buildBlockSegments(mixed.blocks[0], decisions, 'corrected').map((s) => s.text).join(''),
    'We used three tools and twelve samples.')
})

test('keeps identifiers, ranges and measurements out of mixed prose counts', async () => {
  const result = await review('Table 2 shows three results for 3–5 years at 10 kg.', {
    numberRules: { ...preferences.numberRules, flagMixedSentences: true },
  })
  assert.deepEqual(result.findings.filter((finding) => finding.category === 'number_format'), [])
})

test('flags repeated definitions only after a valid first definition in the section', async () => {
  const result = await review('Magnetic resonance imaging (MRI) helped. MRI improved. Magnetic resonance imaging (MRI) continued.')
  const repeats = result.findings.filter((f) => f.subcategory === 'Repeated definition')
  assert.equal(repeats.length, 1)
  assert.equal(repeats[0].suggestion, 'MRI')
  assert.equal(repeats[0].locations[0].start, result.blocks[0].text.lastIndexOf('Magnetic'))
})

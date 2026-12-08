import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { locateFindings, makeChunks, runAiReview, segmentBlocks } from './ai-review'
import type { AiFinding } from '../ai-schema'
import type { DocumentBlock, EditorialPreferences } from '../types'

const proposal: AiFinding = { blockId: 'p-0', original: 'teh', suggestion: 'the', category: 'spelling', subcategory: 'Typo', explanation: 'Misspelling.', confidence: 0.9, manualReview: false }

test('review preserves offsets for long paragraphs and chunks', () => {
  const blocks: DocumentBlock[] = [{ id: 'p-0', index: 0, text: 'a'.repeat(10000) + 'teh end' }]
  const segments = segmentBlocks(blocks)
  assert.equal(makeChunks(segments).length, 5)
  assert.deepEqual(locateFindings([proposal], segments, [])[0].locations[0], { blockId: 'p-0', start: 10000, end: 10003, replacement: 'the' })
})

test('review locates text crossing a segment boundary', () => {
  const segments = segmentBlocks([{ id: 'p-0', index: 0, text: 'a'.repeat(2499) + 'teh end' }])
  assert.deepEqual(locateFindings([proposal], segments, [])[0].locations[0], { blockId: 'p-0', start: 2499, end: 2502, replacement: 'the' })
})

test('ambiguous, invented and duplicate matches are discarded', () => {
  const repeated: DocumentBlock[] = [{ id: 'p-0', index: 0, text: 'teh and teh' }]
  assert.equal(locateFindings([proposal], segmentBlocks(repeated), []).length, 0)
  assert.equal(locateFindings([{ ...proposal, original: 'invented' }], segmentBlocks(repeated), []).length, 0)
  const repeatedAcrossSegments = [{ id: 'p-0', index: 0, text: 'teh' + 'a'.repeat(10000) + 'teh' }]
  assert.equal(locateFindings([proposal], segmentBlocks(repeatedAcrossSegments), []).length, 0)
  const single = segmentBlocks([{ id: 'p-0', index: 0, text: 'teh' }])
  const existing = locateFindings([proposal], single, [])
  assert.equal(locateFindings([proposal], single, existing).length, 0)
})

test('uncertain suggestions need manual review', () => {
  const segments = segmentBlocks([{ id: 'p-0', index: 0, text: 'teh' }])
  assert.equal(locateFindings([{ ...proposal, confidence: 0.5 }], segments, [])[0].status, 'manual_review')
  assert.equal(locateFindings([{ ...proposal, suggestion: null }], segments, [])[0].status, 'manual_review')
})

test('AI findings overlapping existing rule-based findings are discarded', () => {
  const segments = segmentBlocks([{ id: 'p-0', index: 0, text: 'The cat has teh right answer.' }])
  const existing = locateFindings([proposal], segments, [])
  const broadProposal: AiFinding = {
    ...proposal,
    original: 'The cat has teh right answer.',
    suggestion: 'The cat has the right answer.',
    category: 'ai_issues',
  }
  assert.equal(locateFindings([broadProposal], segments, existing).length, 0)
})

test('skips the document-wide pass for a single short segment', async () => {
  const preferences: EditorialPreferences = {
    spelling: 'british',
    serialComma: 'use',
    dateFormat: 'uk',
    numberRules: { unitsAsNumerals: true, spellOutSentenceStart: true, flagMixedSentences: true },
  }
  const modes: string[] = []
  const originalFetch = globalThis.fetch
  globalThis.fetch = async (_input, init) => {
    const body = JSON.parse(String(init?.body)) as { mode: string }
    modes.push(body.mode)
    return Response.json(body.mode === 'context' ? { context: 'Document context.' } : { findings: [] })
  }
  try {
    await runAiReview([{ id: 'p-0', index: 0, text: 'A short sentence.' }], preferences, [])
  } finally {
    globalThis.fetch = originalFetch
  }

  assert.deepEqual(modes, ['context', 'chunk'])
})

test('review processes document chunks concurrently with a bounded worker pool', async () => {
  const preferences: EditorialPreferences = {
    spelling: 'british',
    serialComma: 'use',
    dateFormat: 'uk',
    numberRules: { unitsAsNumerals: true, spellOutSentenceStart: true, flagMixedSentences: true },
  }
  let active = 0
  let peakActive = 0
  const progress: string[] = []
  const originalFetch = globalThis.fetch
  globalThis.fetch = async (_input, init) => {
    const body = JSON.parse(String(init?.body)) as { mode: string }
    if (body.mode !== 'context') {
      active += 1
      peakActive = Math.max(peakActive, active)
      await new Promise((resolve) => setTimeout(resolve, 5))
      active -= 1
    }
    return Response.json(body.mode === 'context' ? { context: 'Document context.' } : { findings: [] })
  }
  try {
    const blocks = Array.from({ length: 60 }, (_, index) => ({ id: `p-${index}`, index, text: 'a'.repeat(2400) }))
    await runAiReview(blocks, preferences, [], ({ detail }) => progress.push(detail))
  } finally {
    globalThis.fetch = originalFetch
  }

  assert.ok(peakActive > 1, 'more than one model call should be active at once')
  assert.equal(peakActive, 40, 'parallel calls should use the full bounded worker pool')
  assert.ok(progress.some((detail) => detail.includes('60 of 60 complete')))
})

test('final consistency review is sent in bounded batches with incremental progress', async () => {
  const preferences: EditorialPreferences = {
    spelling: 'british',
    serialComma: 'use',
    dateFormat: 'uk',
    numberRules: { unitsAsNumerals: true, spellOutSentenceStart: true, flagMixedSentences: true },
  }
  const modes: string[] = []
  const progress: string[] = []
  const originalFetch = globalThis.fetch
  globalThis.fetch = async (_input, init) => {
    const body = JSON.parse(String(init?.body)) as { mode: string }
    modes.push(body.mode)
    return Response.json(body.mode === 'context' ? { context: 'Document context.' } : { findings: [] })
  }
  try {
    await runAiReview([{ id: 'p-0', index: 0, text: 'a'.repeat(5000) }], preferences, [], ({ detail }) => progress.push(detail))
  } finally {
    globalThis.fetch = originalFetch
  }

  assert.equal(modes.filter((mode) => mode === 'chunk').length, 3)
  assert.equal(modes.filter((mode) => mode === 'final').length, 2)
  assert.ok(progress.some((detail) => detail.includes('Comparing document-wide consistency: 2 of 2 complete')))
})
